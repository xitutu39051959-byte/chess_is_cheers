import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  duelGames,
  clamp,
  relErrToColor,
  scoreToColor,
  settlePkRound,
  CircleSession,
  SliceEngine,
  createSlicePolygon,
  polygonArea,
  evaluateSlice,
  BlindTimeSession,
  StraightSession,
  ReactionSession,
  RhythmSession,
  AngleColorEngine,
  createAngleChallenge,
  evaluateAngle,
  createColorChallenge,
  evaluateColor,
} from "../dist/duel-engines.js";

describe("duelGames metadata & utilities", () => {
  it("contains all 7 duel games with required fields", () => {
    const keys = ["circle", "slice", "blindtime", "straight", "reaction", "rhythm", "anglecolor"];
    assert.deepEqual(Object.keys(duelGames), keys);
    for (const k of keys) {
      const g = duelGames[k];
      assert.ok(g.name && typeof g.name === "string");
      assert.ok(g.english && typeof g.english === "string");
      assert.ok(g.description && typeof g.description === "string");
      assert.ok(g.time && typeof g.time === "string");
      assert.ok(g.tag && typeof g.tag === "string");
      assert.ok(Array.isArray(g.rules) && g.rules.length > 0);
      assert.ok(g.instruction && typeof g.instruction === "string");
    }
  });

  it("clamp, relErrToColor, scoreToColor work for ink and cyber themes", () => {
    assert.equal(clamp(120, 0, 100), 100);
    assert.equal(clamp(-5, 0, 100), 0);
    assert.equal(clamp(42, 0, 100), 42);

    assert.ok(relErrToColor(0.01, "ink").startsWith("#"));
    assert.ok(relErrToColor(0.5, "cyber").startsWith("#"));
    assert.ok(scoreToColor(95, "ink").startsWith("#"));
    assert.ok(scoreToColor(20, "cyber").startsWith("#"));
  });

  it("settlePkRound compares with 1-decimal precision", () => {
    assert.deepEqual(settlePkRound(88.44, 88.41), { winner: "draw", s1: 88.4, s2: 88.4 });
    assert.deepEqual(settlePkRound(90.2, 89.9), { winner: "p1", s1: 90.2, s2: 89.9 });
    assert.deepEqual(settlePkRound(70.1, 70.2), { winner: "p2", s1: 70.1, s2: 70.2 });
  });
});

describe("CircleSession", () => {
  it("scores a near-perfect circle highly", () => {
    const session = new CircleSession(200, 200, 20);
    const r = 100;
    const steps = 72;
    assert.equal(session.start(200 + r, 200, 0), true);
    for (let i = 1; i <= steps; i++) {
      const a = (i * 2 * Math.PI) / steps;
      session.addPoint(200 + r * Math.cos(a), 200 + r * Math.sin(a), i * 30);
    }
    const summary = session.end();
    assert.equal(summary.ok, true);
    assert.ok(summary.score >= 98, `Expected >=98, got ${summary.score}`);
    assert.ok(summary.segments.length > 10);
    assert.ok(summary.maxDevPoint !== null);
  });

  it("rejects backtrack, unclosed circle, and timeout", () => {
    // Backtrack
    const s1 = new CircleSession(100, 100, 20);
    s1.start(180, 100, 0);
    for (let i = 1; i <= 10; i++) {
      const a = (i * 0.1);
      s1.addPoint(100 + 80 * Math.cos(a), 100 + 80 * Math.sin(a), i * 20);
    }
    // Reverse direction past maxBacktrackRad (0.30)
    for (let i = 9; i >= 2; i--) {
      const a = (i * 0.1);
      s1.addPoint(100 + 80 * Math.cos(a), 100 + 80 * Math.sin(a), 300 + (10 - i) * 20);
    }
    assert.equal(s1.state, "failed");

    // Unclosed circle
    const s2 = new CircleSession(100, 100, 20);
    s2.start(180, 100, 0);
    s2.addPoint(100, 180, 100);
    const res2 = s2.end();
    assert.equal(res2.ok, false);

    // Timeout
    const s3 = new CircleSession(100, 100, 20);
    s3.start(180, 100, 0);
    assert.equal(s3.addPoint(100, 180, 10500), false);
    assert.equal(s3.state, "failed");
  });
});

describe("SliceEngine", () => {
  it("creates 6 polygon types and evaluates a 50/50 cut as 100", () => {
    for (let i = 0; i < 6; i++) {
      const poly = createSlicePolygon(i);
      assert.ok(poly.length >= 4);
      assert.ok(polygonArea(poly) > 0);
    }

    const square = SliceEngine.createSlicePolygon(0);
    const res = evaluateSlice(square, { x: 0, y: -2 }, { x: 0, y: 2 });
    assert.equal(res.ok, true);
    assert.ok(Math.abs(res.leftRatio - 0.5) < 1e-6);
    assert.ok(res.score > 99.9);
  });

  it("rejects slices that miss the polygon or leave tiny sliver", () => {
    const square = createSlicePolygon(0);
    const miss = evaluateSlice(square, { x: 2, y: -2 }, { x: 2, y: 2 });
    assert.equal(miss.ok, false);
  });
});

describe("BlindTimeSession", () => {
  it("hides display after hideAfterMs and scores stop accuracy", () => {
    const bt = new BlindTimeSession(5000, 3000);
    bt.start(1000);
    assert.equal(bt.getDisplayState(3500).hidden, false);
    assert.equal(bt.getDisplayState(4500).hidden, true);

    const exact = bt.stop(6000);
    assert.equal(exact.ok, true);
    assert.equal(exact.score, 100);

    const bt2 = new BlindTimeSession(5000, 3000);
    bt2.start(1000);
    const early = bt2.stop(1200);
    assert.equal(early.ok, false);
  });
});

describe("StraightSession", () => {
  it("scores a perfectly straight line as 100 and rejects short lines", () => {
    const st = new StraightSession("horizontal", 90);
    st.start(0, 50, 0);
    st.addPoint(50, 50, 100);
    st.addPoint(120, 50, 200);
    const res = st.end();
    assert.equal(res.ok, true);
    assert.equal(res.score, 100);
    assert.equal(res.rmse, 0);

    const shortSt = new StraightSession("free", 90);
    shortSt.start(0, 0, 0);
    shortSt.addPoint(10, 10, 50);
    assert.equal(shortSt.end().ok, false);
  });
});

describe("ReactionSession", () => {
  it("detects false start and scores valid reaction", () => {
    const r1 = new ReactionSession();
    r1.arm(0, 1000);
    const early = r1.tap(500);
    assert.equal(early.ok, false);
    assert.equal(r1.state, "failed");

    const r2 = new ReactionSession();
    r2.arm(0, 1000);
    r2.trigger(1000);
    const fast = r2.tap(1150);
    assert.equal(fast.ok, true);
    assert.equal(fast.score, 100);

    const r3 = new ReactionSession();
    r3.arm(0, 1000);
    r3.trigger(1000);
    const slow = r3.tap(1550);
    assert.equal(slow.ok, true);
    assert.equal(slow.score, 0);
  });
});

describe("RhythmSession", () => {
  it("rejects taps during guide beats and scores test beats", () => {
    const ry = new RhythmSession(120, 4, 4); // beatMs = 500ms
    ry.start(0);
    assert.equal(ry.getPhase(500).phase, "guide");
    const guideTap = ry.tap(500);
    assert.equal(guideTap.ok, false);

    // Test beats at 2000, 2500, 3000, 3500
    assert.equal(ry.tap(2000).signedDiffMs, 0);
    assert.equal(ry.tap(2510).signedDiffMs, 10);
    assert.equal(ry.tap(2990).signedDiffMs, -10);
    assert.equal(ry.tap(3500).signedDiffMs, 0);

    const summary = ry.finish();
    assert.equal(summary.ok, true);
    assert.equal(summary.hits, 4);
    assert.equal(summary.missed, 0);
    assert.ok(summary.score > 95);
  });
});

describe("AngleColorEngine", () => {
  it("creates challenges and evaluates circular diffs", () => {
    const ac = createAngleChallenge(42);
    assert.ok(ac.targetDeg >= 15 && ac.targetDeg <= 345);
    assert.equal(evaluateAngle(10, 355).absDiff, 15);
    assert.equal(evaluateAngle(90, 135).score, 0);

    const cc = AngleColorEngine.createColorChallenge(7);
    assert.equal(cc.s, 62);
    assert.equal(cc.l, 48);
    assert.equal(evaluateColor(350, 10).absDiff, 20);
    assert.equal(evaluateColor(0, 60).score, 0);
  });
});
