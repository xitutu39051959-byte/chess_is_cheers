/**
 * Pure ES Module game metadata, utilities, and 7 hand-feel duel engines.
 * Zero DOM dependencies.
 */

export const duelGames = {
  circle: {
    name: "完美画圆",
    english: "Perfect Circle",
    description: "一笔画出最接近标准正圆的轨迹，考验手部稳定性与弧度控制。",
    time: "10s",
    tag: "轨迹精度",
    rules: [
      "围绕中心点顺时针或逆时针一笔画圆",
      "禁止中途反向折返，需基本闭合圆周",
      "限时 10 秒内完成，按半径均方根误差评分",
    ],
    instruction: "按住并围绕中心画出一个完整的圆",
  },
  slice: {
    name: "精准切分",
    english: "Equal Slice",
    description: "一刀将随机凸多边形切分为面积完全相等的两半。",
    time: "不限",
    tag: "空间直觉",
    rules: [
      "画一条直线穿过目标多边形",
      "系统计算左右两侧面积比例",
      "越接近 50% : 50% 得分越高",
    ],
    instruction: "划出一条直线将图形一分为二",
  },
  blindtime: {
    name: "默数十秒",
    english: "Blind Timer",
    description: "计时器在 3 秒后隐藏读数，凭借内心节拍在目标时刻精准停表。",
    time: "5-10s",
    tag: "时间感知",
    rules: [
      "开始后前 3 秒可见实时计时",
      "3 秒后数字隐藏，需自行默数",
      "在目标时间点点击停止，误差越小分越高",
    ],
    instruction: "默数时间并在目标时刻点击停止",
  },
  straight: {
    name: "笔直一划",
    english: "Straight Line",
    description: "在没有辅助尺的情况下，一笔划出笔直的线段。",
    time: "8s",
    tag: "线条控制",
    rules: [
      "支持自由方向、水平 0° 与对角 45° 模式",
      "线段长度需达到最低要求且限时 8 秒",
      "按各点到目标直线的垂直距离 RMSE 评分",
    ],
    instruction: "一笔划出尽可能笔直的线段",
  },
  reaction: {
    name: "见缝反应",
    english: "Reaction Snap",
    description: "等待信号亮起后以最快速度点击，抢跑将直接判负。",
    time: "3s",
    tag: "神经反射",
    rules: [
      "准备阶段保持静止，切勿提前点击",
      "信号触发后立即点击",
      "160ms 内满分，550ms 及以上为 0 分",
    ],
    instruction: "等待信号亮起后第一时间点击",
  },
  rhythm: {
    name: "节拍同步",
    english: "Rhythm Sync",
    description: "跟随前 4 拍引导建立内心律动，在后 4 拍无声节拍中精准踩点。",
    time: "6s",
    tag: "律动节奏",
    rules: [
      "前 4 拍为引导拍，请勿提前点击",
      "后 4 拍进入盲打测试，按节拍点击",
      "根据命中拍数与平均绝对误差评分",
    ],
    instruction: "听完 4 拍引导后，连续踩准 4 拍",
  },
  anglecolor: {
    name: "色角直觉",
    english: "Angle & Hue",
    description: "仅凭视觉直觉还原目标角度或目标色相，挑战感官极限。",
    time: "不限",
    tag: "感官直觉",
    rules: [
      "角度模式：根据提示角度调整指针方向",
      "色相模式：根据目标色相调整色轮角度",
      "按圆周最小角差计算得分",
    ],
    instruction: "凭直觉调整到与目标一致的角度或色相",
  },
};

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function relErrToColor(relErr, theme = "ink") {
  const t = clamp(relErr, 0, 1);
  if (theme === "cyber") {
    if (t < 0.04) return "#38bdf8";
    if (t < 0.1) return "#22d3ee";
    if (t < 0.2) return "#facc15";
    return "#fb7185";
  }
  // Default "ink" theme
  if (t < 0.04) return "#2d6a4f";
  if (t < 0.1) return "#52796f";
  if (t < 0.2) return "#d97706";
  return "#b91c1c";
}

export function scoreToColor(score, theme = "ink") {
  const s = clamp(score, 0, 100);
  if (theme === "cyber") {
    if (s >= 85) return "#38bdf8";
    if (s >= 65) return "#22d3ee";
    if (s >= 40) return "#facc15";
    return "#fb7185";
  }
  // Default "ink" theme
  if (s >= 85) return "#2d6a4f";
  if (s >= 65) return "#40916c";
  if (s >= 40) return "#d97706";
  return "#b91c1c";
}

export function settlePkRound(s1, s2) {
  const r1 = Math.round(Number(s1) * 10) / 10;
  const r2 = Math.round(Number(s2) * 10) / 10;
  let winner = "draw";
  if (r1 > r2) winner = "p1";
  else if (r2 > r1) winner = "p2";
  return { winner, s1: r1, s2: r2 };
}

function normalizeAngleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export class CircleSession {
  constructor(cx, cy, minRadius = 24) {
    this.cx = cx;
    this.cy = cy;
    this.minRadius = minRadius;
    this.sensitivity = 1.9;
    this.directionLockRad = 0.22;
    this.maxBacktrackRad = 0.3;
    this.minCloseAngle = 1.9 * Math.PI;
    this.fullCircleAngle = 2 * Math.PI;
    this.maxDurationMs = 10000;
    this.minSampleStepPx = 1.4;

    this.state = "idle"; // idle | drawing | done | failed
    this.failReason = null;
    this.startTime = 0;
    this.endTime = 0;
    this.points = [];
    this.segments = [];
    this.cumAngle = 0;
    this.direction = 0;
    this.maxAbsAngle = 0;
    this.score = 0;
    this.meanRadius = 0;
    this.rmse = 0;
    this.maxDevPoint = null;
  }

  start(x, y, nowMs) {
    const dx = x - this.cx;
    const dy = y - this.cy;
    const r = Math.hypot(dx, dy);
    this.state = "drawing";
    this.failReason = null;
    this.startTime = nowMs;
    this.endTime = nowMs;
    this.points = [{ x, y, r, theta: Math.atan2(dy, dx), t: nowMs }];
    this.segments = [];
    this.cumAngle = 0;
    this.direction = 0;
    this.maxAbsAngle = 0;
    this.score = 0;
    this.meanRadius = r;
    this.rmse = 0;
    this.maxDevPoint = null;

    if (r < this.minRadius) {
      this.fail("起点距离圆心过近");
      return false;
    }
    return true;
  }

  addPoint(x, y, nowMs) {
    if (this.state !== "drawing") return false;
    if (nowMs - this.startTime > this.maxDurationMs) {
      this.fail("绘制超时");
      return false;
    }

    const prev = this.points[this.points.length - 1];
    const step = Math.hypot(x - prev.x, y - prev.y);
    if (step < this.minSampleStepPx) return false;

    const dx = x - this.cx;
    const dy = y - this.cy;
    const r = Math.hypot(dx, dy);
    if (r < this.minRadius * 0.5) {
      this.fail("轨迹过于靠近圆心");
      return false;
    }

    const theta = Math.atan2(dy, dx);
    const dTheta = normalizeAngleDiff(theta, prev.theta);
    this.cumAngle += dTheta;

    if (this.direction === 0 && Math.abs(this.cumAngle) >= this.directionLockRad) {
      this.direction = this.cumAngle > 0 ? 1 : -1;
    }

    const directedAngle = this.direction !== 0 ? this.cumAngle * this.direction : Math.abs(this.cumAngle);
    if (directedAngle > this.maxAbsAngle) {
      this.maxAbsAngle = directedAngle;
    } else if (this.direction !== 0 && this.maxAbsAngle - directedAngle > this.maxBacktrackRad) {
      this.fail("禁止反向折返");
      return false;
    }

    const pt = { x, y, r, theta, dTheta: Math.abs(dTheta), t: nowMs };
    this.points.push(pt);
    this.segments.push({
      x1: prev.x,
      y1: prev.y,
      x2: x,
      y2: y,
      dTheta: Math.abs(dTheta),
      r,
    });
    this.endTime = nowMs;
    return true;
  }

  fail(reason) {
    this.state = "failed";
    this.failReason = reason || "无效轨迹";
    this.score = 0;
  }

  computeScore() {
    if (this.points.length < 3) {
      this.score = 0;
      return 0;
    }

    let totalWeight = 0;
    let weightedRSum = 0;
    for (let i = 1; i < this.points.length; i++) {
      const w = this.points[i].dTheta || 0.001;
      weightedRSum += w * this.points[i].r;
      totalWeight += w;
    }
    const meanR = totalWeight > 0 ? weightedRSum / totalWeight : this.points[0].r;
    this.meanRadius = meanR;

    let sqErrSum = 0;
    let maxDev = -1;
    let maxPt = null;
    for (let i = 1; i < this.points.length; i++) {
      const p = this.points[i];
      const w = p.dTheta || 0.001;
      const dev = Math.abs(p.r - meanR);
      sqErrSum += w * dev * dev;
      if (dev > maxDev) {
        maxDev = dev;
        maxPt = { x: p.x, y: p.y, dev };
      }
    }

    const rmse = meanR > 0 ? Math.sqrt(sqErrSum / totalWeight) / meanR : 1;
    this.rmse = rmse;
    this.maxDevPoint = maxPt;
    this.score = clamp(100 * (1 - rmse * this.sensitivity), 0, 100);
    return this.score;
  }

  end() {
    if (this.state !== "drawing") return this.getSummary();
    if (Math.abs(this.cumAngle) < this.minCloseAngle) {
      this.fail("圆周未闭合");
      return this.getSummary();
    }
    this.computeScore();
    this.state = "done";
    return this.getSummary();
  }

  getSummary() {
    return {
      ok: this.state === "done",
      state: this.state,
      failReason: this.failReason,
      score: this.score,
      meanRadius: this.meanRadius,
      rmse: this.rmse,
      cumAngle: this.cumAngle,
      durationMs: this.endTime - this.startTime,
      maxDevPoint: this.maxDevPoint,
      segments: this.segments,
    };
  }
}

// --- SliceEngine ---

const SLICE_POLYGONS = [
  // 0: 正方形
  [
    { x: -0.75, y: -0.75 },
    { x: 0.75, y: -0.75 },
    { x: 0.75, y: 0.75 },
    { x: -0.75, y: 0.75 },
  ],
  // 1: 菱形
  [
    { x: 0, y: -0.88 },
    { x: 0.82, y: 0 },
    { x: 0, y: 0.88 },
    { x: -0.82, y: 0 },
  ],
  // 2: 梯形
  [
    { x: -0.45, y: -0.7 },
    { x: 0.45, y: -0.7 },
    { x: 0.85, y: 0.7 },
    { x: -0.85, y: 0.7 },
  ],
  // 3: 正五边形
  Array.from({ length: 5 }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    return { x: Math.cos(a) * 0.82, y: Math.sin(a) * 0.82 };
  }),
  // 4: 不规则凸六边形
  [
    { x: -0.35, y: -0.82 },
    { x: 0.52, y: -0.68 },
    { x: 0.86, y: -0.05 },
    { x: 0.42, y: 0.78 },
    { x: -0.48, y: 0.72 },
    { x: -0.84, y: -0.15 },
  ],
  // 5: 十六边形近似圆
  Array.from({ length: 16 }, (_, i) => {
    const a = (i * 2 * Math.PI) / 16;
    return { x: Math.cos(a) * 0.82, y: Math.sin(a) * 0.82 };
  }),
];

export function createSlicePolygon(seedIndex = 0) {
  const idx = ((Math.floor(seedIndex) % SLICE_POLYGONS.length) + SLICE_POLYGONS.length) % SLICE_POLYGONS.length;
  return SLICE_POLYGONS[idx].map((p) => ({ x: p.x, y: p.y }));
}

export function polygonArea(pts) {
  if (!pts || pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) * 0.5;
}

function clipPolygonHalfPlane(poly, p1, p2, keepLeft) {
  if (!poly || poly.length < 3) return [];
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const side = (pt) => {
    const cross = dx * (pt.y - p1.y) - dy * (pt.x - p1.x);
    return keepLeft ? cross >= -1e-9 : cross <= 1e-9;
  };
  const intersect = (a, b) => {
    const da = dx * (a.y - p1.y) - dy * (a.x - p1.x);
    const db = dx * (b.y - p1.y) - dy * (b.x - p1.x);
    const denom = da - db;
    if (Math.abs(denom) < 1e-12) return { x: a.x, y: a.y };
    const t = da / denom;
    return {
      x: a.x + t * (b.x - a.x),
      y: a.y + t * (b.y - a.y),
    };
  };

  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const curr = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const currIn = side(curr);
    const prevIn = side(prev);
    if (currIn) {
      if (!prevIn) out.push(intersect(prev, curr));
      out.push(curr);
    } else if (prevIn) {
      out.push(intersect(prev, curr));
    }
  }
  return out;
}

export function evaluateSlice(poly, p1, p2) {
  if (!poly || poly.length < 3) {
    return { ok: false, reason: "无效多边形" };
  }
  if (Math.hypot(p2.x - p1.x, p2.y - p1.y) < 1e-6) {
    return { ok: false, reason: "切线过短" };
  }

  const totalArea = polygonArea(poly);
  if (totalArea <= 1e-9) {
    return { ok: false, reason: "多边形面积为零" };
  }

  const leftPoly = clipPolygonHalfPlane(poly, p1, p2, true);
  const rightPoly = clipPolygonHalfPlane(poly, p1, p2, false);
  const leftArea = polygonArea(leftPoly);
  const rightArea = polygonArea(rightPoly);

  if (leftPoly.length < 3 || rightPoly.length < 3 || leftArea < totalArea * 0.01 || rightArea < totalArea * 0.01) {
    return { ok: false, reason: "切线未有效穿过图形" };
  }

  const leftRatio = leftArea / totalArea;
  const rightRatio = rightArea / totalArea;
  const diffPct = Math.abs(leftRatio - rightRatio) * 100;
  const score = clamp(100 - Math.abs(leftRatio - 0.5) * 100 * 3.2, 0, 100);

  return {
    ok: true,
    leftPoly,
    rightPoly,
    leftRatio,
    rightRatio,
    diffPct,
    score,
  };
}

export const SliceEngine = {
  createSlicePolygon,
  polygonArea,
  evaluateSlice,
};

// --- BlindTimeSession ---

export class BlindTimeSession {
  constructor(targetMs = 5000, hideAfterMs = 3000) {
    this.targetMs = targetMs;
    this.hideAfterMs = hideAfterMs;
    this.startTime = 0;
    this.started = false;
  }

  start(nowMs) {
    this.startTime = nowMs;
    this.started = true;
  }

  getDisplayState(nowMs) {
    if (!this.started) {
      return { elapsedMs: 0, hidden: false };
    }
    const elapsedMs = Math.max(0, nowMs - this.startTime);
    return {
      elapsedMs,
      hidden: elapsedMs > this.hideAfterMs,
    };
  }

  stop(nowMs) {
    if (!this.started) {
      return { ok: false, reason: "尚未开始", elapsedMs: 0, targetMs: this.targetMs, diffMs: this.targetMs, score: 0 };
    }
    const elapsedMs = Math.max(0, nowMs - this.startTime);
    this.started = false;
    const diffMs = Math.abs(elapsedMs - this.targetMs);
    if (elapsedMs < 500) {
      return {
        ok: false,
        reason: "过早停止",
        elapsedMs,
        targetMs: this.targetMs,
        diffMs,
        score: 0,
      };
    }
    const score = clamp(100 * (1 - diffMs / this.targetMs), 0, 100);
    return {
      ok: true,
      elapsedMs,
      targetMs: this.targetMs,
      diffMs,
      score,
    };
  }
}

// --- StraightSession ---

export class StraightSession {
  constructor(mode = "free", minLength = 90) {
    this.mode = mode; // "free" | "horizontal" | "diagonal"
    this.minLength = minLength;
    this.maxDurationMs = 8000;
    this.points = [];
    this.startTime = 0;
    this.state = "idle";
    this.failReason = null;
  }

  start(x, y, nowMs) {
    this.state = "drawing";
    this.failReason = null;
    this.startTime = nowMs;
    this.points = [{ x, y, t: nowMs }];
  }

  addPoint(x, y, nowMs) {
    if (this.state !== "drawing") return false;
    if (nowMs - this.startTime > this.maxDurationMs) {
      this.state = "failed";
      this.failReason = "绘制超时";
      return false;
    }
    this.points.push({ x, y, t: nowMs });
    return true;
  }

  end() {
    if (this.state === "failed") {
      return { ok: false, reason: this.failReason, score: 0, rmse: 0, maxDevPoint: null, refLine: null };
    }
    if (this.points.length < 2) {
      return { ok: false, reason: "点数不足", score: 0, rmse: 0, maxDevPoint: null, refLine: null };
    }

    const first = this.points[0];
    const last = this.points[this.points.length - 1];
    const span = Math.hypot(last.x - first.x, last.y - first.y);
    if (span < this.minLength) {
      return { ok: false, reason: "线段长度不足", score: 0, rmse: 0, maxDevPoint: null, refLine: null };
    }

    let p1 = first;
    let p2 = last;
    if (this.mode === "horizontal") {
      p2 = { x: first.x + (last.x >= first.x ? span : -span), y: first.y };
    } else if (this.mode === "diagonal") {
      const dirX = last.x >= first.x ? 1 : -1;
      const dirY = last.y >= first.y ? 1 : -1;
      const d = span / Math.SQRT2;
      p2 = { x: first.x + dirX * d, y: first.y + dirY * d };
    }

    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const lineLen = Math.hypot(dx, dy) || 1;

    let sqSum = 0;
    let maxDev = -1;
    let maxDevPoint = null;
    for (const pt of this.points) {
      const dist = Math.abs(dy * pt.x - dx * pt.y + p2.x * p1.y - p2.y * p1.x) / lineLen;
      sqSum += dist * dist;
      if (dist > maxDev) {
        maxDev = dist;
        maxDevPoint = { x: pt.x, y: pt.y, dev: dist };
      }
    }

    const rmse = Math.sqrt(sqSum / this.points.length);
    const score = clamp(100 * (1 - rmse / 25), 0, 100);
    this.state = "done";

    return {
      ok: true,
      score,
      rmse,
      length: span,
      maxDevPoint,
      refLine: { p1, p2 },
    };
  }
}

// --- ReactionSession ---

export class ReactionSession {
  constructor() {
    this.state = "idle"; // idle | armed | go | done | failed
    this.goAt = 0;
    this.goTime = 0;
    this.failReason = null;
  }

  arm(nowMs, delayMs) {
    this.state = "armed";
    this.goAt = nowMs + delayMs;
    this.goTime = 0;
    this.failReason = null;
  }

  trigger(nowMs) {
    if (this.state !== "armed") return false;
    this.state = "go";
    this.goTime = nowMs;
    return true;
  }

  tap(nowMs) {
    if (this.state === "armed") {
      this.state = "failed";
      this.failReason = "抢跑犯规";
      return { ok: false, reason: "抢跑犯规", score: 0 };
    }
    if (this.state !== "go") {
      return { ok: false, reason: "当前状态不可点击", score: 0 };
    }
    const reactionMs = Math.max(0, nowMs - this.goTime);
    const score = clamp(100 * (1 - (reactionMs - 160) / (550 - 160)), 0, 100);
    this.state = "done";
    return {
      ok: true,
      reactionMs,
      score,
    };
  }
}

// --- RhythmSession ---

export class RhythmSession {
  constructor(bpm = 100, guideBeats = 4, testBeats = 4) {
    this.bpm = bpm;
    this.guideBeats = guideBeats;
    this.testBeats = testBeats;
    this.beatMs = 60000 / bpm;
    this.startTime = 0;
    this.targets = [];
    this.hits = [];
    this.started = false;
  }

  start(nowMs) {
    this.startTime = nowMs;
    this.started = true;
    this.targets = [];
    for (let i = 0; i < this.testBeats; i++) {
      this.targets.push({
        index: i,
        time: nowMs + (this.guideBeats + i) * this.beatMs,
        matched: false,
        signedDiffMs: null,
      });
    }
    this.hits = [];
  }

  getPhase(nowMs) {
    if (!this.started) return { phase: "idle", beatIndex: -1 };
    const elapsed = nowMs - this.startTime;
    const beatIndex = Math.floor(elapsed / this.beatMs);
    if (beatIndex < this.guideBeats) {
      return { phase: "guide", beatIndex };
    }
    if (beatIndex < this.guideBeats + this.testBeats) {
      return { phase: "test", beatIndex: beatIndex - this.guideBeats };
    }
    return { phase: "finished", beatIndex: this.testBeats };
  }

  tap(nowMs) {
    if (!this.started) return { ok: false, reason: "尚未开始" };
    const { phase } = this.getPhase(nowMs);
    if (phase === "guide") {
      return { ok: false, phase: "guide", reason: "引导拍期间请勿点击" };
    }

    let bestTarget = null;
    let bestAbs = Infinity;
    for (const t of this.targets) {
      if (t.matched) continue;
      const absDiff = Math.abs(nowMs - t.time);
      if (absDiff < bestAbs) {
        bestAbs = absDiff;
        bestTarget = t;
      }
    }

    if (!bestTarget) {
      return { ok: false, reason: "所有测试拍已匹配" };
    }

    bestTarget.matched = true;
    bestTarget.signedDiffMs = nowMs - bestTarget.time;
    this.hits.push(bestTarget.signedDiffMs);

    return {
      ok: true,
      beatIndex: bestTarget.index,
      signedDiffMs: bestTarget.signedDiffMs,
    };
  }

  finish() {
    const matched = this.targets.filter((t) => t.matched);
    const hitCount = matched.length;
    const missed = this.testBeats - hitCount;
    if (hitCount === 0) {
      return {
        ok: false,
        hits: 0,
        missed: this.testBeats,
        avgAbsMs: this.beatMs,
        score: 0,
      };
    }

    const avgAbsMs =
      matched.reduce((acc, t) => acc + Math.abs(t.signedDiffMs), 0) / hitCount;
    const accuracyScore = clamp(100 * (1 - avgAbsMs / (this.beatMs * 0.5)), 0, 100);
    const completionRatio = hitCount / this.testBeats;
    const score = clamp(accuracyScore * completionRatio, 0, 100);

    return {
      ok: true,
      hits: hitCount,
      missed,
      avgAbsMs,
      score,
    };
  }
}

// --- AngleColorEngine ---

function pseudoRandom(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function circularDegDiff(target, actual) {
  let d = ((actual - target + 180) % 360 + 360) % 360 - 180;
  if (d === -180 && actual > target) d = 180;
  return d;
}

export function createAngleChallenge(seed = 1) {
  const r = pseudoRandom(seed);
  const targetDeg = Math.round(15 + r * (345 - 15));
  return { targetDeg };
}

export function evaluateAngle(targetDeg, actualDeg) {
  const diffDeg = circularDegDiff(targetDeg, actualDeg);
  const absDiff = Math.abs(diffDeg);
  const score = clamp(100 * (1 - absDiff / 45), 0, 100);
  return { diffDeg, absDiff, score };
}

export function createColorChallenge(seed = 1) {
  const r = pseudoRandom(seed);
  const h = Math.floor(r * 360) % 360;
  return { h, s: 62, l: 48 };
}

export function evaluateColor(targetHue, actualHue) {
  const diffHue = circularDegDiff(targetHue, actualHue);
  const absDiff = Math.abs(diffHue);
  const score = clamp(100 * (1 - absDiff / 60), 0, 100);
  return { diffHue, absDiff, score };
}

export const AngleColorEngine = {
  createAngleChallenge,
  evaluateAngle,
  createColorChallenge,
  evaluateColor,
};
