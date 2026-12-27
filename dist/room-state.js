import {boardRules, savedMoves} from './game-rules.js';

// archived indicates a completed game has been filed. Only opening a record
// from the archive creates a read-only session.
export function openArchive(state) {
  state.archive = {engine: state.engine, moves: savedMoves(state.kind, state.engine)};
  return state;
}

export function fullEngine(state) {
  return state.archive?.engine ?? state.engine;
}

export function canSave(state) {
  return !!state && !state.puzzle && !state.endgame && !state.archive;
}

export function readOnly(state) {
  return !!state?.archive || state?.reviewStep != null;
}

export function seekReview(state, target) {
  if (!state.archive && state.kind !== 'gomoku') return;
  const rules = boardRules[state.kind];
  const total = state.archive?.moves.length ?? rules.moves(state.engine).length;
  const step = Math.max(0, Math.min(total, target));
  // Gomoku already derives its numbered board directly from the full history.
  if (state.archive && state.kind !== 'gomoku') {
    state.engine = step === total ? state.archive.engine : rules.restore(state.archive.moves.slice(0, step), state.puzzle);
  }
  state.reviewStep = step === total ? null : step;
  state.selected = null;
  state.goDead = null;
}

export function initialZoom(appearance) {
  // 150% was the previous default, without a distinct user preference flag.
  if (!appearance.manualZoom && Number(appearance.zoom) === 1.5) return 1;
  return Math.max(1, Math.min(1.5, Number(appearance.zoom) || 1));
}
