import {boardRules, savedMoves} from './game-rules.js';

// archived indicates a completed game has been filed. Only opening a record
// from the archive creates a read-only session.
export function openArchive(state) {
  state.archive = {engine: state.engine, moves: savedMoves(state.kind, state.engine)};
  return state;
}

export function fullEngine(state) {
  return state.archive?.engine ?? state.reviewSource?.engine ?? state.engine;
}

export function canSave(state) {
  return !!state && !state.puzzle && !state.endgame && !state.archive && !state.practice;
}

export function readOnly(state) {
  return !!state?.archive || state?.reviewStep != null;
}

export function canReview(state) {
  return !!state && !state.endgame && !state.puzzle && !state.practice;
}

export function seekReview(state, target) {
  if (!canReview(state) || !Number.isInteger(target)) return;
  const rules = boardRules[state.kind];
  const source = state.archive ?? state.reviewSource;
  const total = source?.moves.length ?? rules.moves(state.engine).length;
  const step = Math.max(0, Math.min(total, target));
  // Gomoku derives the numbered board directly from its full history.
  if (state.kind !== 'gomoku') {
    if (step === total && source) {
      state.engine = source.engine;
      state.goDead = source.goDead;
      state.reviewSource = null;
    } else if (step < total) {
      const original = source ?? {
        engine: state.engine, moves: savedMoves(state.kind, state.engine), goDead: state.goDead
      };
      const position = rules.restore(original.moves.slice(0, step), state.puzzle);
      if (!state.archive) state.reviewSource = original;
      state.engine = position;
      state.goDead = null;
    }
  }
  state.reviewStep = step === total ? null : step;
  state.selected = null;
}

export function studyPosition(state) {
  const kind = state.kind;
  if (state.endgame || state.puzzle || !['gomoku','xiangqi'].includes(kind)) return null;
  const history = savedMoves(kind, fullEngine(state));
  const moves = history.slice(0, state.reviewStep ?? history.length);
  const engine = boardRules[kind].restore(moves);
  return engine.winner === null ? {kind, engine, moves} : null;
}

export function startPractice(origin) {
  if (!canReview(origin) || origin.thinking || (origin.archive && origin.reviewStep == null)) return null;
  const position = studyPosition(origin);
  if (!position) return null;
  const {kind, engine, moves} = position;
  return {
    kind, engine, mode:'local', aiLevel:origin.aiLevel, thinking:false, selected:null,
    practice:{origin, base:moves.length}, startedAt:Date.now(), archived:false
  };
}

export function canUndo(state) {
  return !readOnly(state) && boardRules[state.kind].moves(state.engine).length > (state.practice?.base ?? 0);
}

// Keep just the removed moves per decision. Replaying a computer reply must
// reproduce the original move, even if another difficulty has since been set.
export function undoTurn(state) {
  if (!canUndo(state)) return false;
  const {kind, engine, mode, recordId, archived} = state;
  const rules = boardRules[kind], base = state.practice?.base ?? 0;
  const moves = savedMoves(kind, engine);
  let n = moves.length;
  do {
    engine.undo();
    n--;
  } while (mode === 'ai' && n > base && rules.turn(engine) === (state.botSide ?? 2));
  (state.redo ??= []).push({tail:moves.slice(n), recordId, archived, goDead:state.goDead});
  state.selected = state.goDead = null;
  state.archived = false;
  return true;
}

export function redoTurn(state) {
  if (readOnly(state) || !state.redo?.length) return false;
  const {tail, recordId, archived, goDead} = state.redo.at(-1);
  const moves = savedMoves(state.kind, state.engine).concat(tail);
  state.engine = boardRules[state.kind].restore(moves);
  Object.assign(state, {recordId, archived, goDead, selected:null});
  state.redo.pop();
  return true;
}

export function initialZoom(appearance) {
  // 150% was the previous default, without a distinct user preference flag.
  if (!appearance.manualZoom && Number(appearance.zoom) === 1.5) return 1;
  return Math.max(1, Math.min(1.5, Number(appearance.zoom) || 1));
}
