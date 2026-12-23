import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

const page = readFileSync(new URL("../app/index.html", import.meta.url), "utf8");
const script = page.match(/<script>([\s\S]*)<\/script>/)[1];
const app = new Function(`${script}
  return { METHODS, extraction, extractionAtRatio, directions, problem, readShot, createR2Reader, createPourTracker };`)();

const near = (a, b, margin = 1e-6) => assert.ok(Math.abs(a - b) < margin, `${a} is not close to ${b}`);
const range = (from, to, step) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

test("extraction is yield times TDS divided by dose", () => {
  near(app.extraction(18, 36, 9), 18);
  near(app.extraction(18, 40, 9), 20);
});

test("directions always lead to the chosen target", () => {
  for (const [method, m] of Object.entries(app.METHODS))
    for (const e0 of range(14, 26, 1.5)) for (const r0 of m.ratios)
      for (const e of range(14, 26, 1.5)) for (const r of m.ratios)
        for (const keep of ["dose", "yield"]) {
          const plan = app.directions(method, { dose: 18, out: 18 * r0, tds: e0 / r0 }, { e, t: e / r }, keep);
          near(plan.out / plan.dose, r);
          near(keep === "dose" ? plan.dose : plan.out, keep === "dose" ? 18 : 18 * r0);
          near(app.extractionAtRatio(method, e0, r0, r0), e0);
          if (r > r0) assert.ok(plan.mid > e0);
          if (r < r0) assert.ok(plan.mid < e0);
          if (plan.gap > 0.5) assert.equal(plan.grind, "finer");
          if (plan.gap < -0.5) assert.equal(plan.grind, "coarser");
          assert.doesNotMatch(JSON.stringify(plan), /NaN|undefined|Infinity|null/);
        }
});

test("impossible numbers are refused", () => {
  assert.ok(app.problem("espresso", { dose: 18, out: 36, tds: 1.3 }));
  assert.ok(app.problem("pour", { dose: 15, out: 220, tds: 9 }));
  assert.ok(app.problem("pour", { dose: NaN, out: 220, tds: 1.3 }));
  assert.equal(app.problem("espresso", { dose: 18, out: 36, tds: 9 }), "");
});

test("the shot weight ignores a spike and a cup that is lifted early", () => {
  const point = (weight, status, time) => ({ time, status, shot: { weight } });
  const pour = [point(20, "Extract", 10000), point(36, "retracting", 25000)];
  const end = weight => Array(12).fill(point(weight, "retracting", 27000));
  const spike = [...end(36.4), point(54.9, "retracting", 27500)];
  assert.equal(app.readShot({ id: 1, data: [...pour, ...spike] }).weight, 36.4);
  assert.equal(app.readShot({ id: 1, data: [...pour, ...end(-80)] }).weight, 36);
  assert.equal(app.readShot({ id: 1, data: [...pour, ...end(36.4)] }).seconds, 25);
  assert.equal(app.readShot({}), null);
  assert.equal(app.readShot(null), null);
});

const frame = (cmd, ...data) => {
  const bytes = [0xdf, 0xdf, 3, cmd, data.length, ...data];
  return [...bytes, bytes.reduce((a, b) => a + b, 0) & 0xff];
};

test("an R2 result is read, also when it arrives in pieces", () => {
  const messages = [frame(0, 0, 11), frame(0, 0, 0), frame(0, 2, 0x03, 0x2f)].flat();
  const result = { type: "result", tds: 8.15, rounds: 1 };
  assert.deepEqual(app.createR2Reader().push(messages).at(-1), result);
  const reader = app.createR2Reader();
  assert.deepEqual(messages.flatMap(byte => reader.push([byte])).at(-1), result);
});

test("an R2 message with a wrong checksum is dropped", () => {
  const broken = frame(0, 2, 0x03, 0x2f);
  broken[broken.length - 1] ^= 1;
  const events = app.createR2Reader().push([...frame(0, 0, 0), ...broken]);
  assert.ok(!events.some(e => e.type === "result"));
});

test("the R2 reports a missing sample", () => {
  const [event] = app.createR2Reader().push(frame(0xfe, 0, 2, 3));
  assert.equal(event.type, "error");
  assert.match(event.text, /no liquid/);
});

// The tare setting is how long the machine takes to respond, or null if it never does.
// The tray setting is what the empty scale reads at the start, for example after an earlier brew.
test("weighing a pour over gives the dose, water and yield", () => {
  for (const server of [90, 250, 420]) for (const brewer of [70, 130, 420]) for (const dose of [12, 15, 30])
    for (const tray of [0, 65, -400, -server]) for (const delay of [0, 400, 1500, null]) {
      const label = `server ${server}, brewer ${brewer}, dose ${dose}, tray ${tray}, tare ${delay}`;
      const tracker = app.createPourTracker(), water = dose * 16, held = dose * 2;
      const results = [];
      let time = 0, offset = tray, tareAt = null, reading = 0;
      const ramp = (from, to, ms) => {
        for (const start = time; time < start + ms; time += 130) {
          const weight = from + (to - from) * (time - start) / ms;
          if (tareAt !== null && time >= tareAt) { offset = -weight; tareAt = null; }
          reading = weight + offset;
          const view = tracker.feed(reading + 0.05 * Math.sin(time), time);
          if (view.result) results.push(view.result);
        }
      };
      const hold = (weight, ms) => ramp(weight, weight, ms);
      const tap = () => {
        const answer = tracker.tap();
        assert.ok(!answer.error, `${answer.error} ${label}`);
        assert.ok(answer.tare);
        if (delay !== null) tareAt = time + delay;
        return answer;
      };
      const settle = weight => {
        hold(weight, delay === null ? 6000 : 2500);
        if (delay !== null) near(reading, 0, 0.1);
      };

      hold(server, 1500);
      tap();
      settle(server);
      hold(server + brewer, 1500);
      tap();
      settle(server + brewer);
      const full = server + brewer + dose;
      hold(full, 1500);
      near(tap().result.dose, dose, 0.15);
      settle(full);

      ramp(full, full + water / 2, 15000);
      hold(0, 2000);
      hold(full + water / 2, 5000);
      ramp(full + water / 2, full + water, 15000);
      hold(full + water, 20000);
      assert.equal(results.length, 0, `finished too soon: ${label}`);

      ramp(full + water, server + water - held, 500);
      hold(server + water - held, 2500);
      assert.equal(results.length, 1, `no yield: ${label}`);
      near(results[0].yield, water - held, 0.25);
      near(results[0].water, water, 0.25);
    }
});
