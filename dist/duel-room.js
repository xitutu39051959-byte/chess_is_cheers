import {
  duelGames,
  clamp,
  relErrToColor,
  scoreToColor,
  settlePkRound,
  CircleSession,
  SliceEngine,
  BlindTimeSession,
  StraightSession,
  ReactionSession,
  RhythmSession,
  AngleColorEngine,
} from "./duel-engines.js";

const STORAGE_THEME_KEY = "duel_theme_v1";
const STORAGE_BEST_PREFIX = "duel_best_v1_";

export function duelArt(kind) {
  const arts = {
    circle: {
      label: "TRAJECTORY · 10S",
      svg: `
        <rect width="220" height="180" rx="12" fill="none"/>
        <line x1="110" y1="20" x2="110" y2="160" stroke="currentColor" stroke-opacity="0.16" stroke-width="1"/>
        <line x1="30" y1="90" x2="190" y2="90" stroke="currentColor" stroke-opacity="0.16" stroke-width="1"/>
        <circle cx="110" cy="90" r="52" fill="none" stroke="currentColor" stroke-opacity="0.24" stroke-dasharray="4 4" stroke-width="1.5"/>
        <path d="M110 38 A52 52 0 1 1 64 114" fill="none" stroke="#b63b2e" stroke-width="4" stroke-linecap="round"/>
        <circle cx="110" cy="90" r="4" fill="#b63b2e"/>
      `,
    },
    slice: {
      label: "GEOMETRY · 50:50",
      svg: `
        <polygon points="62,38 158,44 172,126 50,136" fill="currentColor" fill-opacity="0.08" stroke="currentColor" stroke-opacity="0.35" stroke-width="2"/>
        <line x1="42" y1="142" x2="178" y2="34" stroke="#b63b2e" stroke-width="3" stroke-dasharray="6 4" stroke-linecap="round"/>
        <circle cx="88" cy="72" r="3" fill="#2d6a4f"/>
        <circle cx="132" cy="106" r="3" fill="#b45309"/>
      `,
    },
    blindtime: {
      label: "CHRONO · BLIND",
      svg: `
        <circle cx="110" cy="90" r="52" fill="none" stroke="currentColor" stroke-opacity="0.22" stroke-width="2"/>
        <circle cx="110" cy="90" r="42" fill="none" stroke="#b63b2e" stroke-opacity="0.35" stroke-dasharray="3 5" stroke-width="2"/>
        <line x1="110" y1="90" x2="110" y2="52" stroke="#b63b2e" stroke-width="3" stroke-linecap="round"/>
        <line x1="110" y1="90" x2="138" y2="90" stroke="currentColor" stroke-opacity="0.6" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="110" cy="90" r="4" fill="currentColor"/>
      `,
    },
    straight: {
      label: "VECTOR · 8S",
      svg: `
        <line x1="36" y1="126" x2="184" y2="54" stroke="currentColor" stroke-opacity="0.22" stroke-dasharray="5 5" stroke-width="2"/>
        <path d="M36 126 Q110 88 184 54" fill="none" stroke="#2d6a4f" stroke-width="4" stroke-linecap="round"/>
        <circle cx="36" cy="126" r="4.5" fill="#2d6a4f"/>
        <circle cx="184" cy="54" r="4.5" fill="#b63b2e"/>
      `,
    },
    reaction: {
      label: "REFLEX · MS",
      svg: `
        <circle cx="110" cy="90" r="48" fill="none" stroke="currentColor" stroke-opacity="0.18" stroke-width="2"/>
        <circle cx="110" cy="90" r="30" fill="#b63b2e" fill-opacity="0.16" stroke="#b63b2e" stroke-width="2"/>
        <circle cx="110" cy="90" r="12" fill="#b63b2e"/>
      `,
    },
    rhythm: {
      label: "TEMPO · 4+4",
      svg: `
        <line x1="34" y1="90" x2="186" y2="90" stroke="currentColor" stroke-opacity="0.25" stroke-width="2"/>
        <circle cx="54" cy="90" r="7" fill="currentColor" fill-opacity="0.35"/>
        <circle cx="91" cy="90" r="7" fill="currentColor" fill-opacity="0.35"/>
        <circle cx="129" cy="90" r="9" fill="#2d6a4f"/>
        <circle cx="166" cy="90" r="9" fill="#b63b2e"/>
      `,
    },
    anglecolor: {
      label: "SENSE · HUE/DEG",
      svg: `
        <circle cx="110" cy="90" r="48" fill="none" stroke="currentColor" stroke-opacity="0.22" stroke-width="8"/>
        <path d="M110 42 A48 48 0 0 1 158 90" fill="none" stroke="#b63b2e" stroke-width="8" stroke-linecap="round"/>
        <line x1="110" y1="90" x2="146" y2="58" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <circle cx="110" cy="90" r="5" fill="currentColor"/>
      `,
    },
  };
  const item = arts[kind] || arts.circle;
  return `<div class="puzzle-card-art illustrated"><svg viewBox="0 0 220 180" aria-hidden="true">${item.svg}</svg><small>${item.label}</small></div>`;
}

class DuelAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.channels = {
      p1: { osc: null, gain: null },
      p2: { osc: null, gain: null },
    };
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this.stopAll();
    }
  }

  ensureCtx() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  startTone(slot, freq = 320) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const ch = this.channels[slot];
    if (!ch) return;
    if (!ch.osc) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.035, ctx.currentTime + 0.02);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      ch.osc = osc;
      ch.gain = gain;
    } else {
      ch.osc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.02);
    }
  }

  updateTone(slot, freq) {
    const ctx = this.ctx;
    const ch = this.channels[slot];
    if (!ctx || !ch || !ch.osc || !this.enabled) return;
    ch.osc.frequency.setTargetAtTime(clamp(freq, 140, 880), ctx.currentTime, 0.02);
  }

  stopTone(slot) {
    const ctx = this.ctx;
    const ch = this.channels[slot];
    if (!ctx || !ch || !ch.osc) return;
    try {
      ch.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.02);
      ch.osc.stop(ctx.currentTime + 0.06);
    } catch {
      // ignore
    }
    ch.osc = null;
    ch.gain = null;
  }

  beep(freq = 520, durationSec = 0.07, volume = 0.05) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationSec + 0.01);
  }

  playCue(type) {
    if (!this.enabled) return;
    if (type === "tick") this.beep(660, 0.045, 0.045);
    else if (type === "accentTick") this.beep(880, 0.06, 0.055);
    else if (type === "go") this.beep(784, 0.09, 0.06);
    else if (type === "win") {
      this.beep(523.25, 0.08, 0.05);
      setTimeout(() => this.beep(659.25, 0.1, 0.05), 80);
    } else if (type === "fail") {
      this.beep(220, 0.14, 0.05);
    }
  }

  stopAll() {
    this.stopTone("p1");
    this.stopTone("p2");
  }
}

export class DuelRoom {
  constructor(host, { onBack, onTutorial, getSoundEnabled, onToggleSound } = {}) {
    this.host = host;
    this.onBack = onBack || (() => {});
    this.onTutorial = onTutorial || (() => {});
    this.getSoundEnabled = getSoundEnabled || (() => true);
    this.onToggleSound = onToggleSound || (() => {});

    this.kind = "circle";
    this.mode = "solo"; // "solo" | "pk"
    this.theme = this._loadTheme();
    this.audio = new DuelAudio();
    this.audio.setEnabled(this.getSoundEnabled());

    this.pkScore = { p1: 0, p2: 0 };
    this.roundSeed = 1;
    this.rafId = null;
    this.timers = new Set();
    this.resizeObserver = null;
    this.onOrientationChange = null;
    this.activePointers = new Map(); // pointerId -> slot ("p1" | "p2")

    this.panes = {
      p1: this._createEmptyPaneState("p1"),
      p2: this._createEmptyPaneState("p2"),
    };
    this.pkSettled = null;
  }

  _createEmptyPaneState(slot) {
    return {
      slot,
      canvas: null,
      ctx: null,
      width: 0,
      height: 0,
      dpr: 1,
      scoreEl: null,
      hintEl: null,
      actionEl: null,
      session: null,
      result: null,
      extra: {},
    };
  }

  _loadTheme() {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      return saved === "cyber" ? "cyber" : "ink";
    } catch {
      return "ink";
    }
  }

  _saveTheme(theme) {
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // ignore
    }
  }

  _getBestScore(kind) {
    try {
      const val = Number(localStorage.getItem(STORAGE_BEST_PREFIX + kind));
      return Number.isFinite(val) && val > 0 ? val : 0;
    } catch {
      return 0;
    }
  }

  _setBestScore(kind, score) {
    const prev = this._getBestScore(kind);
    if (score > prev) {
      try {
        localStorage.setItem(STORAGE_BEST_PREFIX + kind, String(Math.round(score * 10) / 10));
      } catch {
        // ignore
      }
      return true;
    }
    return false;
  }

  _setTimer(fn, ms) {
    const id = setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
    return id;
  }

  _clearTimers() {
    for (const id of this.timers) {
      clearTimeout(id);
    }
    this.timers.clear();
  }

  syncSound(enabled) {
    this.audio.setEnabled(enabled);
    if (this.soundBtn) {
      this.soundBtn.textContent = enabled ? "🔊" : "🔇";
      this.soundBtn.title = enabled ? "关闭音效" : "开启音效";
    }
  }

  open(kind = "circle") {
    if (duelGames[kind]) {
      this.kind = kind;
    }
    this.deactivate();
    this.audio.setEnabled(this.getSoundEnabled());
    this._render();
    this._bindEvents();
    this._startRound();
    this._startLoop();
  }

  deactivate() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this._clearTimers();
    this.audio.stopAll();
    this.activePointers.clear();
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.onOrientationChange) {
      window.removeEventListener("orientationchange", this.onOrientationChange);
      this.onOrientationChange = null;
    }
  }

  _render() {
    const gameOptions = Object.entries(duelGames)
      .map(([k, g]) => `<option value="${k}" ${k === this.kind ? "selected" : ""}>${g.name}</option>`)
      .join("");

    const best = this._getBestScore(this.kind);
    const soundOn = this.getSoundEnabled();

    this.host.innerHTML = `
      <div class="duel-view" data-duel-theme="${this.theme}">
        <header class="duel-hud">
          <div class="duel-hud-left">
            <button type="button" class="duel-btn" data-action="back">← 返回</button>
            <select class="duel-game-select" aria-label="选择游戏">${gameOptions}</select>
          </div>
          <div class="duel-hud-center">
            <div class="duel-segmented" role="group" aria-label="模式切换">
              <button type="button" data-mode="solo" class="${this.mode === "solo" ? "is-active" : ""}">单人模式</button>
              <button type="button" data-mode="pk" class="${this.mode === "pk" ? "is-active" : ""}">双人 PK</button>
            </div>
          </div>
          <div class="duel-hud-right">
            ${
              this.mode === "solo"
                ? `<span class="duel-pill">最高 <strong data-best-val>${best ? best.toFixed(1) : "--"}</strong></span>`
                : `<span class="duel-pill duel-pk-score-pill">
                     <strong class="p1">P1 ${this.pkScore.p1}</strong>
                     <span>:</span>
                     <strong class="p2">${this.pkScore.p2} P2</strong>
                   </span>
                   <button type="button" class="duel-btn duel-btn-icon" data-action="reset-pk" title="重置比分">↺</button>`
            }
            <button type="button" class="duel-btn" data-action="theme">${this.theme === "ink" ? "墨韵" : "深蓝"}</button>
            <button type="button" class="duel-btn duel-btn-icon" data-action="sound" title="${soundOn ? "关闭音效" : "开启音效"}">${soundOn ? "🔊" : "🔇"}</button>
            <button type="button" class="duel-btn duel-btn-icon" data-action="tutorial" title="玩法说明">?</button>
          </div>
        </header>
        <main class="duel-stage"></main>
      </div>
    `;

    this.rootEl = this.host.querySelector(".duel-view");
    this.stageEl = this.host.querySelector(".duel-stage");
    this.bestEl = this.host.querySelector("[data-best-val]");
    this.soundBtn = this.host.querySelector('[data-action="sound"]');

    this._renderStagePanes();
  }

  _renderStagePanes() {
    const isPk = this.mode === "pk";
    const isPortrait = window.innerHeight >= window.innerWidth;
    this.stageEl.classList.toggle("is-pk-portrait", isPk && isPortrait);
    this.stageEl.classList.toggle("is-pk-landscape", isPk && !isPortrait);

    const paneHtml = (slot, label, rotated) => `
      <section class="duel-pane duel-pane-${slot} ${rotated ? "is-rotated" : ""}" data-slot="${slot}">
        <canvas class="duel-canvas" data-slot="${slot}"></canvas>
        <div class="duel-pane-hud">
          <span class="duel-pane-badge">${label}</span>
          <span class="duel-pane-badge duel-pane-score" data-score="${slot}">--</span>
        </div>
        <div class="duel-pane-hint" data-hint="${slot}">${duelGames[this.kind].instruction}</div>
        <div class="duel-pane-actions" data-actions="${slot}"></div>
      </section>
    `;

    if (isPk) {
      this.stageEl.innerHTML =
        paneHtml("p2", "P2", isPortrait) +
        paneHtml("p1", "P1", false);
    } else {
      this.stageEl.innerHTML = paneHtml("p1", duelGames[this.kind].name, false);
    }

    for (const slot of isPk ? ["p1", "p2"] : ["p1"]) {
      const pane = this.panes[slot];
      pane.canvas = this.stageEl.querySelector(`canvas[data-slot="${slot}"]`);
      pane.ctx = pane.canvas.getContext("2d");
      pane.scoreEl = this.stageEl.querySelector(`[data-score="${slot}"]`);
      pane.hintEl = this.stageEl.querySelector(`[data-hint="${slot}"]`);
      pane.actionEl = this.stageEl.querySelector(`[data-actions="${slot}"]`);
      this._bindCanvasPointerEvents(pane.canvas, slot);
    }

    this._resizeCanvases();
  }

  _bindEvents() {
    this.host.querySelector('[data-action="back"]').addEventListener("click", () => {
      this.deactivate();
      this.onBack();
    });

    this.host.querySelector(".duel-game-select").addEventListener("change", (e) => {
      this.kind = e.target.value;
      this.open(this.kind);
    });

    this.host.querySelectorAll("[data-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextMode = btn.dataset.mode;
        if (nextMode !== this.mode) {
          this.mode = nextMode;
          this.open(this.kind);
        }
      });
    });

    const resetBtn = this.host.querySelector('[data-action="reset-pk"]');
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        this.pkScore = { p1: 0, p2: 0 };
        this.open(this.kind);
      });
    }

    this.host.querySelector('[data-action="theme"]').addEventListener("click", () => {
      this.theme = this.theme === "ink" ? "cyber" : "ink";
      this._saveTheme(this.theme);
      this.rootEl.setAttribute("data-duel-theme", this.theme);
      const themeBtn = this.host.querySelector('[data-action="theme"]');
      if (themeBtn) themeBtn.textContent = this.theme === "ink" ? "墨韵" : "深蓝";
    });

    this.soundBtn.addEventListener("click", () => {
      const next = !this.getSoundEnabled();
      this.onToggleSound(next);
      this.syncSound(next);
    });

    this.host.querySelector('[data-action="tutorial"]').addEventListener("click", () => {
      this.onTutorial(this.kind);
    });

    this._syncPkLayout = () => {
      if (!this.stageEl) return;
      const isPk = this.mode === "pk";
      const isPortrait = window.innerHeight >= window.innerWidth;
      this.stageEl.classList.toggle("is-pk-portrait", isPk && isPortrait);
      this.stageEl.classList.toggle("is-pk-landscape", isPk && !isPortrait);
      const p2Pane = this.stageEl.querySelector('.duel-pane[data-slot="p2"]');
      if (p2Pane) p2Pane.classList.toggle("is-rotated", isPk && isPortrait);
      this._resizeCanvases();
    };

    this.resizeObserver = new ResizeObserver(() => {
      this._syncPkLayout();
    });
    this.resizeObserver.observe(this.stageEl);

    this.onOrientationChange = () => {
      this._syncPkLayout();
    };
    window.addEventListener("orientationchange", this.onOrientationChange);
  }

  _resizeCanvases() {
    const slots = this.mode === "pk" ? ["p1", "p2"] : ["p1"];
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    for (const slot of slots) {
      const pane = this.panes[slot];
      if (!pane.canvas) continue;
      const rect = pane.canvas.getBoundingClientRect();
      pane.width = Math.max(1, rect.width);
      pane.height = Math.max(1, rect.height);
      pane.dpr = dpr;
      pane.canvas.width = Math.round(pane.width * dpr);
      pane.canvas.height = Math.round(pane.height * dpr);
      pane.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  _getCanvasPoint(pane, clientX, clientY) {
    const rect = pane.canvas.getBoundingClientRect();
    let x = clientX - rect.left;
    let y = clientY - rect.top;
    // If rotated 180deg (P2 in portrait PK), CSS transform already rotates the element,
    // so rect.left/top is top-left in viewport, meaning local coordinates are inverted.
    const isRotated = pane.canvas.parentElement.classList.contains("is-rotated");
    if (isRotated) {
      x = rect.width - x;
      y = rect.height - y;
    }
    return { x, y };
  }

  _bindCanvasPointerEvents(canvas, slot) {
    canvas.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      this.activePointers.set(e.pointerId, slot);
      const pane = this.panes[slot];
      const pt = this._getCanvasPoint(pane, e.clientX, e.clientY);
      this._onPointerDown(pane, pt.x, pt.y, performance.now());
    });

    canvas.addEventListener("pointermove", (e) => {
      if (this.activePointers.get(e.pointerId) !== slot) return;
      const pane = this.panes[slot];
      const events = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [e];
      for (const ev of events) {
        const pt = this._getCanvasPoint(pane, ev.clientX, ev.clientY);
        this._onPointerMove(pane, pt.x, pt.y, performance.now());
      }
    });

    const endHandler = (e) => {
      if (this.activePointers.get(e.pointerId) !== slot) return;
      this.activePointers.delete(e.pointerId);
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      const pane = this.panes[slot];
      const pt = this._getCanvasPoint(pane, e.clientX, e.clientY);
      this._onPointerUp(pane, pt.x, pt.y, performance.now());
    };

    canvas.addEventListener("pointerup", endHandler);
    canvas.addEventListener("pointercancel", endHandler);
  }

  _startRound() {
    this._clearTimers();
    this.audio.stopAll();
    this.pkSettled = null;
    const oldResult = this.stageEl.querySelector(".duel-pk-result");
    if (oldResult) oldResult.remove();

    this.roundSeed += 1;
    const slots = this.mode === "pk" ? ["p1", "p2"] : ["p1"];

    // Shared round parameters for PK fairness
    const straightModes = ["free", "horizontal", "diagonal"];
    const sharedStraightMode = straightModes[this.roundSeed % straightModes.length];
    const sharedBlindTarget = this.roundSeed % 2 === 0 ? 10000 : 5000;
    const sharedReactionDelay = 1500 + Math.random() * 2500;
    const sharedBpm = 90 + (this.roundSeed * 7) % 26;
    const sharedAngleColorType = this.roundSeed % 2 === 0 ? "color" : "angle";
    const sharedChallenge =
      sharedAngleColorType === "angle"
        ? AngleColorEngine.createAngleChallenge(this.roundSeed)
        : AngleColorEngine.createColorChallenge(this.roundSeed);

    for (const slot of slots) {
      const pane = this.panes[slot];
      pane.result = null;
      pane.session = null;
      pane.extra = {};
      if (pane.scoreEl) pane.scoreEl.textContent = "--";
      if (pane.actionEl) pane.actionEl.innerHTML = "";

      if (this.kind === "circle") {
        pane.hintEl.textContent = duelGames.circle.instruction;
      } else if (this.kind === "slice") {
        pane.extra.poly = SliceEngine.createSlicePolygon(this.roundSeed);
        pane.hintEl.textContent = duelGames.slice.instruction;
      } else if (this.kind === "blindtime") {
        pane.session = new BlindTimeSession(sharedBlindTarget, 3000);
        pane.hintEl.textContent = `目标 ${(sharedBlindTarget / 1000).toFixed(2)}s · 点击开始`;
      } else if (this.kind === "straight") {
        pane.extra.mode = sharedStraightMode;
        const label = sharedStraightMode === "free" ? "自由方向" : sharedStraightMode === "horizontal" ? "水平 0°" : "斜线 45°";
        pane.hintEl.textContent = `${label} · 一笔划出直线`;
      } else if (this.kind === "reaction") {
        pane.session = new ReactionSession();
        pane.session.arm(performance.now(), sharedReactionDelay);
        pane.hintEl.textContent = "等待信号亮起…切勿抢跑";
      } else if (this.kind === "rhythm") {
        pane.session = new RhythmSession(sharedBpm, 4, 4);
        pane.extra.bpm = sharedBpm;
        pane.extra.lastBeatPlayed = -1;
        pane.hintEl.textContent = `${sharedBpm} BPM · 点击开始 4+4 节拍`;
      } else if (this.kind === "anglecolor") {
        pane.extra.subMode = sharedAngleColorType;
        pane.extra.challenge = sharedChallenge;
        pane.extra.actualDeg = 0;
        pane.extra.dragging = false;
        pane.hintEl.textContent =
          sharedAngleColorType === "angle"
            ? `目标角度 ${sharedChallenge.targetDeg}° · 拖动指针还原`
            : "拖动色环指针还原目标色相";
        this._mountAngleColorSubmit(pane);
      }
    }

    if (this.kind === "reaction") {
      this._setTimer(() => {
        const now = performance.now();
        let anyTriggered = false;
        for (const slot of slots) {
          const pane = this.panes[slot];
          if (pane.session && pane.session.state === "armed") {
            pane.session.trigger(now);
            pane.hintEl.textContent = "立即点击！";
            anyTriggered = true;
          }
        }
        if (anyTriggered) this.audio.playCue("go");
      }, sharedReactionDelay);
    }
  }

  _mountAngleColorSubmit(pane) {
    if (!pane.actionEl) return;
    pane.actionEl.innerHTML = `<button type="button" class="duel-action-btn">锁定提交</button>`;
    const btn = pane.actionEl.querySelector("button");
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (pane.result) return;
      const { subMode, challenge, actualDeg } = pane.extra;
      const evalRes =
        subMode === "angle"
          ? AngleColorEngine.evaluateAngle(challenge.targetDeg, actualDeg)
          : AngleColorEngine.evaluateColor(challenge.h, actualDeg);
      this._finishPane(pane, { ok: true, ...evalRes, actualDeg });
    });
  }

  _onPointerDown(pane, x, y, now) {
    if (pane.result) {
      if (this.mode === "solo") {
        this._startRound();
      }
      return;
    }

    if (this.kind === "circle") {
      const cx = pane.width / 2;
      const cy = pane.height / 2;
      const session = new CircleSession(cx, cy, 24);
      pane.session = session;
      const ok = session.start(x, y, now);
      if (!ok) {
        this._finishPane(pane, session.getSummary());
      } else {
        this.audio.startTone(pane.slot, 340);
      }
    } else if (this.kind === "slice") {
      pane.extra.cutStart = { x, y };
      pane.extra.cutEnd = { x, y };
    } else if (this.kind === "blindtime") {
      if (!pane.session.started) {
        pane.session.start(now);
        pane.hintEl.textContent = "计时中… 3秒后隐藏，到点点击停止";
        this.audio.playCue("tick");
      } else {
        const res = pane.session.stop(now);
        this._finishPane(pane, res);
      }
    } else if (this.kind === "straight") {
      const session = new StraightSession(pane.extra.mode || "free", 90);
      pane.session = session;
      session.start(x, y, now);
      this.audio.startTone(pane.slot, 360);
    } else if (this.kind === "reaction") {
      const res = pane.session.tap(now);
      this._finishPane(pane, res);
    } else if (this.kind === "rhythm") {
      if (!pane.session.started) {
        if (this.mode === "pk") {
          for (const s of ["p1", "p2"]) {
            this.panes[s].session.start(now);
            this.panes[s].hintEl.textContent = "听前 4 拍引导…";
          }
        } else {
          pane.session.start(now);
          pane.hintEl.textContent = "听前 4 拍引导…";
        }
      } else {
        const res = pane.session.tap(now);
        if (res.ok) {
          this.audio.playCue("tick");
          pane.hintEl.textContent = `第 ${res.beatIndex + 1} 拍 ${res.signedDiffMs >= 0 ? "+" : ""}${Math.round(res.signedDiffMs)}ms`;
        } else if (res.phase === "guide") {
          pane.hintEl.textContent = res.reason;
        }
      }
    } else if (this.kind === "anglecolor") {
      pane.extra.dragging = true;
      this._updateAngleColorFromPoint(pane, x, y);
    }
  }

  _onPointerMove(pane, x, y, now) {
    if (pane.result) return;

    if (this.kind === "circle" && pane.session && pane.session.state === "drawing") {
      const ok = pane.session.addPoint(x, y, now);
      if (!ok && pane.session.state === "failed") {
        this.audio.stopTone(pane.slot);
        this._finishPane(pane, pane.session.getSummary());
      } else if (pane.session.points.length > 3) {
        const score = pane.session.computeScore();
        pane.scoreEl.textContent = `${score.toFixed(1)}%`;
        this.audio.updateTone(pane.slot, 280 + score * 3.2);
      }
    } else if (this.kind === "slice" && pane.extra.cutStart) {
      pane.extra.cutEnd = { x, y };
    } else if (this.kind === "straight" && pane.session && pane.session.state === "drawing") {
      const ok = pane.session.addPoint(x, y, now);
      if (!ok && pane.session.state === "failed") {
        this.audio.stopTone(pane.slot);
        this._finishPane(pane, pane.session.end());
      } else {
        this.audio.updateTone(pane.slot, 340 + (pane.session.points.length % 40) * 3);
      }
    } else if (this.kind === "anglecolor" && pane.extra.dragging) {
      this._updateAngleColorFromPoint(pane, x, y);
    }
  }

  _onPointerUp(pane, x, y, now) {
    if (pane.result) return;

    if (this.kind === "circle" && pane.session && pane.session.state === "drawing") {
      this.audio.stopTone(pane.slot);
      const summary = pane.session.end();
      this._finishPane(pane, summary);
    } else if (this.kind === "slice" && pane.extra.cutStart) {
      const cx = pane.width / 2;
      const cy = pane.height / 2;
      const scale = Math.min(pane.width, pane.height) * 0.34;
      const p1 = { x: (pane.extra.cutStart.x - cx) / scale, y: (pane.extra.cutStart.y - cy) / scale };
      const p2 = { x: (x - cx) / scale, y: (y - cy) / scale };
      const res = SliceEngine.evaluateSlice(pane.extra.poly, p1, p2);
      if (!res.ok) {
        pane.extra.cutStart = null;
        pane.extra.cutEnd = null;
        pane.hintEl.textContent = res.reason + " · 请重新划动";
      } else {
        this._finishPane(pane, res);
      }
    } else if (this.kind === "straight" && pane.session && pane.session.state === "drawing") {
      this.audio.stopTone(pane.slot);
      const res = pane.session.end();
      this._finishPane(pane, res);
    } else if (this.kind === "anglecolor") {
      pane.extra.dragging = false;
    }
  }

  _updateAngleColorFromPoint(pane, x, y) {
    const cx = pane.width / 2;
    const cy = pane.height / 2;
    let deg = (Math.atan2(y - cy, x - cx) * 180) / Math.PI + 90;
    deg = ((deg % 360) + 360) % 360;
    pane.extra.actualDeg = Math.round(deg);
  }

  _finishPane(pane, res) {
    pane.result = res;
    const score = res.ok ? res.score : 0;
    pane.scoreEl.textContent = res.ok ? `${score.toFixed(1)}` : "0.0";
    pane.scoreEl.style.color = scoreToColor(score, this.theme);

    if (pane.actionEl) pane.actionEl.innerHTML = "";

    if (res.ok) {
      this.audio.playCue("win");
      if (this.mode === "solo") {
        const isNewBest = this._setBestScore(this.kind, score);
        if (this.bestEl) {
          this.bestEl.textContent = this._getBestScore(this.kind).toFixed(1);
        }
        pane.hintEl.textContent = isNewBest ? "新纪录！点击画布再来一局" : "完成！点击画布再来一局";
      } else {
        pane.hintEl.textContent = "已完成，等待对手…";
      }
    } else {
      this.audio.playCue("fail");
      pane.hintEl.textContent = `${res.failReason || res.reason || "挑战失败"}${this.mode === "solo" ? " · 点击重试" : ""}`;
    }

    if (this.mode === "pk") {
      const p1 = this.panes.p1.result;
      const p2 = this.panes.p2.result;
      if (p1 && p2 && !this.pkSettled) {
        const settled = settlePkRound(p1.ok ? p1.score : 0, p2.ok ? p2.score : 0);
        this.pkSettled = settled;
        if (settled.winner === "p1") this.pkScore.p1 += 1;
        else if (settled.winner === "p2") this.pkScore.p2 += 1;
        this._updatePkHudScore();
        this._showPkResultCapsule(settled);
      }
    }
  }

  _updatePkHudScore() {
    const p1El = this.host.querySelector(".duel-pk-score-pill .p1");
    const p2El = this.host.querySelector(".duel-pk-score-pill .p2");
    if (p1El) p1El.textContent = `P1 ${this.pkScore.p1}`;
    if (p2El) p2El.textContent = `${this.pkScore.p2} P2`;
  }

  _showPkResultCapsule(settled) {
    const winnerText = settled.winner === "p1" ? "P1 胜" : settled.winner === "p2" ? "P2 胜" : "平局";
    const el = document.createElement("div");
    el.className = "duel-pk-result";
    el.innerHTML = `
      <span class="duel-pk-winner">${winnerText}</span>
      <span class="duel-pk-scores">${settled.s1.toFixed(1)} : ${settled.s2.toFixed(1)}</span>
      <button type="button" class="duel-btn is-active" data-next-pk>下一局</button>
    `;
    el.querySelector("[data-next-pk]").addEventListener("click", () => this._startRound());
    this.stageEl.appendChild(el);
  }

  _startLoop() {
    const tick = (now) => {
      this._updateTick(now);
      this._drawAll(now);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _updateTick(now) {
    if (this.kind !== "rhythm") return;
    const slots = this.mode === "pk" ? ["p1", "p2"] : ["p1"];
    for (const slot of slots) {
      const pane = this.panes[slot];
      const sess = pane.session;
      if (!sess || !sess.started || pane.result) continue;
      const { phase, beatIndex } = sess.getPhase(now);
      if (phase === "guide" && beatIndex !== pane.extra.lastBeatPlayed) {
        pane.extra.lastBeatPlayed = beatIndex;
        if (slot === "p1") {
          this.audio.playCue(beatIndex === 0 ? "accentTick" : "tick");
        }
        pane.hintEl.textContent = `引导拍 ${beatIndex + 1} / 4`;
      } else if (phase === "test") {
        pane.hintEl.textContent = `盲打拍 ${beatIndex + 1} / 4 · 请点击`;
      } else if (phase === "finished") {
        this._finishPane(pane, sess.finish());
      }
    }
  }

  _drawAll(now) {
    const slots = this.mode === "pk" ? ["p1", "p2"] : ["p1"];
    for (const slot of slots) {
      const pane = this.panes[slot];
      if (!pane.ctx) continue;
      const ctx = pane.ctx;
      const w = pane.width;
      const h = pane.height;
      ctx.clearRect(0, 0, w, h);

      if (this.kind === "circle") this._drawCircle(pane, ctx, w, h);
      else if (this.kind === "slice") this._drawSlice(pane, ctx, w, h);
      else if (this.kind === "blindtime") this._drawBlindTime(pane, ctx, w, h, now);
      else if (this.kind === "straight") this._drawStraight(pane, ctx, w, h);
      else if (this.kind === "reaction") this._drawReaction(pane, ctx, w, h);
      else if (this.kind === "rhythm") this._drawRhythm(pane, ctx, w, h, now);
      else if (this.kind === "anglecolor") this._drawAngleColor(pane, ctx, w, h);
    }
  }

  _colors() {
    const isCyber = this.theme === "cyber";
    return {
      grid: isCyber ? "rgba(148, 163, 184, 0.16)" : "rgba(111, 102, 91, 0.18)",
      text: isCyber ? "#e2e8f0" : "#241f1a",
      muted: isCyber ? "#94a3b8" : "#6f665b",
      accent: isCyber ? "#38bdf8" : "#b63b2e",
      green: isCyber ? "#22c55e" : "#2d6a4f",
      amber: isCyber ? "#f59e0b" : "#b45309",
      red: isCyber ? "#ef4444" : "#b63b2e",
    };
  }

  _drawCircle(pane, ctx, w, h) {
    const c = this._colors();
    const cx = w / 2;
    const cy = h / 2;

    // 1px crosshairs & 40px ticks
    ctx.strokeStyle = c.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(w, cy);
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, h);
    for (let d = 40; d < Math.max(w, h) / 2; d += 40) {
      ctx.moveTo(cx + d, cy - 4);
      ctx.lineTo(cx + d, cy + 4);
      ctx.moveTo(cx - d, cy - 4);
      ctx.lineTo(cx - d, cy + 4);
      ctx.moveTo(cx - 4, cy + d);
      ctx.lineTo(cx + 4, cy + d);
      ctx.moveTo(cx - 4, cy - d);
      ctx.lineTo(cx + 4, cy - d);
    }
    ctx.stroke();

    // Forbidden center dashed ring
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = c.red;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const sess = pane.session;
    if (!sess) return;
    const meanR = sess.meanRadius || 60;

    for (const seg of sess.segments) {
      const relErr = meanR > 0 ? Math.abs(seg.r - meanR) / meanR : 0;
      ctx.strokeStyle = relErrToColor(relErr, this.theme);
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
    }

    if (pane.result && pane.result.ok && pane.result.meanRadius > 0) {
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = c.muted;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, pane.result.meanRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const md = pane.result.maxDevPoint;
      if (md) {
        const pct = ((md.dev / pane.result.meanRadius) * 100).toFixed(1);
        ctx.fillStyle = c.red;
        ctx.beginPath();
        ctx.moveTo(md.x, md.y - 6);
        ctx.lineTo(md.x + 6, md.y);
        ctx.lineTo(md.x, md.y + 6);
        ctx.lineTo(md.x - 6, md.y);
        ctx.closePath();
        ctx.fill();

        ctx.font = "600 12px sans-serif";
        ctx.fillText(`最大偏差 +${pct}%`, md.x + 10, md.y - 8);
      }
    }
  }

  _drawSlice(pane, ctx, w, h) {
    const c = this._colors();
    const cx = w / 2;
    const cy = h / 2;
    const scale = Math.min(w, h) * 0.34;
    const poly = pane.extra.poly;
    if (!poly) return;

    const toPx = (p) => ({ x: cx + p.x * scale, y: cy + p.y * scale });

    if (pane.result && pane.result.ok) {
      const drawHalf = (pts, fill) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        pts.forEach((p, i) => {
          const px = toPx(p);
          if (i === 0) ctx.moveTo(px.x, px.y);
          else ctx.lineTo(px.x, px.y);
        });
        ctx.closePath();
        ctx.fill();
      };
      drawHalf(pane.result.leftPoly, this.theme === "cyber" ? "rgba(56, 189, 248, 0.28)" : "rgba(45, 106, 79, 0.25)");
      drawHalf(pane.result.rightPoly, this.theme === "cyber" ? "rgba(245, 158, 11, 0.28)" : "rgba(182, 59, 46, 0.22)");

      ctx.fillStyle = c.text;
      ctx.font = "700 15px monospace";
      ctx.textAlign = "center";
      ctx.fillText(
        `${(pane.result.leftRatio * 100).toFixed(1)}% / ${(pane.result.rightRatio * 100).toFixed(1)}%`,
        cx,
        cy + scale + 28
      );
    } else {
      ctx.fillStyle = this.theme === "cyber" ? "rgba(56, 189, 248, 0.1)" : "rgba(111, 102, 91, 0.1)";
      ctx.strokeStyle = c.muted;
      ctx.lineWidth = 2;
      ctx.beginPath();
      poly.forEach((p, i) => {
        const px = toPx(p);
        if (i === 0) ctx.moveTo(px.x, px.y);
        else ctx.lineTo(px.x, px.y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    if (pane.extra.cutStart && pane.extra.cutEnd) {
      ctx.save();
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = c.accent;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(pane.extra.cutStart.x, pane.extra.cutStart.y);
      ctx.lineTo(pane.extra.cutEnd.x, pane.extra.cutEnd.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawBlindTime(pane, ctx, w, h, now) {
    const c = this._colors();
    const cx = w / 2;
    const cy = h / 2;
    const sess = pane.session;
    if (!sess) return;

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    if (pane.result) {
      const actualS = (pane.result.elapsedMs / 1000).toFixed(3);
      const diffMs = Math.round(pane.result.elapsedMs - pane.result.targetMs);
      ctx.fillStyle = c.text;
      ctx.font = "700 40px monospace";
      ctx.fillText(`${actualS}s`, cx, cy - 16);

      ctx.fillStyle = diffMs === 0 ? c.green : Math.abs(diffMs) < 300 ? c.amber : c.red;
      ctx.font = "600 15px monospace";
      ctx.fillText(`${diffMs >= 0 ? "慢 +" : "快 "}${diffMs} ms`, cx, cy + 24);
      return;
    }

    const st = sess.getDisplayState(now);
    ctx.fillStyle = c.muted;
    ctx.font = "600 14px monospace";
    ctx.fillText(`目标 ${(sess.targetMs / 1000).toFixed(2)}s`, cx, cy - 42);

    if (!sess.started) {
      ctx.fillStyle = c.text;
      ctx.font = "700 36px monospace";
      ctx.fillText("0.00s", cx, cy);
    } else if (!st.hidden) {
      ctx.fillStyle = c.accent;
      ctx.font = "700 44px monospace";
      ctx.fillText(`${(st.elapsedMs / 1000).toFixed(2)}s`, cx, cy);
    } else {
      ctx.fillStyle = c.muted;
      ctx.font = "600 22px serif";
      ctx.fillText("默数中…", cx, cy);
    }
  }

  _drawStraight(pane, ctx, w, h) {
    const c = this._colors();
    const sess = pane.session;
    if (!sess || sess.points.length < 2) {
      ctx.fillStyle = c.muted;
      ctx.font = "600 14px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("按住一笔划出直线", w / 2, h / 2);
      return;
    }

    ctx.strokeStyle = c.green;
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    sess.points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();

    if (pane.result && pane.result.ok && pane.result.refLine) {
      const { p1, p2 } = pane.result.refLine;
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = c.muted;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.restore();

      const md = pane.result.maxDevPoint;
      if (md) {
        ctx.fillStyle = c.red;
        ctx.beginPath();
        ctx.arc(md.x, md.y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  _drawReaction(pane, ctx, w, h) {
    const c = this._colors();
    const cx = w / 2;
    const cy = h / 2;
    const sess = pane.session;
    if (!sess) return;

    let fill = c.muted;
    let label = "等待信号…";
    if (sess.state === "go") {
      fill = c.accent;
      label = "点击！";
    } else if (sess.state === "failed") {
      fill = c.red;
      label = "抢跑犯规";
    } else if (sess.state === "done" && pane.result) {
      fill = c.green;
      label = `${Math.round(pane.result.reactionMs)} ms`;
    }

    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(cx, cy, 48, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.font = "700 16px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, cx, cy);
  }

  _drawRhythm(pane, ctx, w, h, now) {
    const c = this._colors();
    const cx = w / 2;
    const cy = h / 2;
    const sess = pane.session;
    if (!sess) return;

    const total = sess.guideBeats + sess.testBeats;
    const span = Math.min(w * 0.78, 320);
    const startX = cx - span / 2;
    const step = span / (total - 1);

    ctx.strokeStyle = c.grid;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(startX, cy);
    ctx.lineTo(startX + span, cy);
    ctx.stroke();

    const phaseInfo = sess.started ? sess.getPhase(now) : { phase: "idle", beatIndex: -1 };
    const activeIdx =
      phaseInfo.phase === "guide"
        ? phaseInfo.beatIndex
        : phaseInfo.phase === "test"
          ? sess.guideBeats + phaseInfo.beatIndex
          : -1;

    for (let i = 0; i < total; i++) {
      const bx = startX + i * step;
      const isGuide = i < sess.guideBeats;
      const isActive = i === activeIdx;
      ctx.fillStyle = isActive ? c.accent : isGuide ? c.muted : c.grid;
      ctx.beginPath();
      ctx.arc(bx, cy, isActive ? 10 : 6, 0, Math.PI * 2);
      ctx.fill();

      if (!isGuide) {
        const t = sess.targets[i - sess.guideBeats];
        if (t && t.matched) {
          ctx.fillStyle = Math.abs(t.signedDiffMs) < 60 ? c.green : c.amber;
          ctx.font = "600 11px monospace";
          ctx.textAlign = "center";
          ctx.fillText(`${t.signedDiffMs >= 0 ? "+" : ""}${Math.round(t.signedDiffMs)}`, bx, cy - 18);
        }
      }
    }

    if (pane.result && pane.result.ok) {
      ctx.fillStyle = c.text;
      ctx.font = "700 14px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`平均误差 ${Math.round(pane.result.avgAbsMs)} ms`, cx, cy + 36);
    }
  }

  _drawAngleColor(pane, ctx, w, h) {
    const c = this._colors();
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.28;
    const { subMode, challenge, actualDeg } = pane.extra;

    if (subMode === "color") {
      // Target swatch
      ctx.fillStyle = `hsl(${challenge.h}, ${challenge.s}%, ${challenge.l}%)`;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2);
      ctx.fill();

      // Hue ring
      for (let d = 0; d < 360; d += 6) {
        ctx.strokeStyle = `hsl(${d}, 62%, 48%)`;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(cx, cy, r, ((d - 90) * Math.PI) / 180, ((d + 7 - 90) * Math.PI) / 180);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = c.muted;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = c.text;
      ctx.font = "700 16px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`目标 ${challenge.targetDeg}°`, cx, cy - r - 18);
    }

    const rad = ((actualDeg - 90) * Math.PI) / 180;
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(rad) * r, cy + Math.sin(rad) * r);
    ctx.stroke();

    if (pane.result && pane.result.ok) {
      const targetDeg = subMode === "angle" ? challenge.targetDeg : challenge.h;
      const tRad = ((targetDeg - 90) * Math.PI) / 180;
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = c.green;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(tRad) * r, cy + Math.sin(tRad) * r);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = c.text;
      ctx.font = "600 13px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`误差 ${Math.round(pane.result.absDiff)}°`, cx, cy + r + 24);
    }
  }
}
