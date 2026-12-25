const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const window = {}; vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../js/calc.js"), "utf8"), { window, Intl, Date, JSON });
const C = window.KHCalc, D = (y, m, d) => new Date(y, m - 1, d, 12), plain = o => JSON.parse(JSON.stringify(o));
const goal = o => ({ id: "a", name: "x", kind: "action", cadence: "daily", target: 1, min: 0, unit: "", ...o });
const doc = o => ({ v: 2, start: "2026-12-25", why: "", currency: "MAD", goals: [goal()], logs: {}, days: {}, ...o });

test("month runs from the start date to the day before it next month", () => {
  const m = C.month("2026-12-25", 1, D(2026, 12, 25));
  assert.equal(C.dateKey(m.last), "2027-01-24"); assert.equal(m.days, 31); assert.equal(m.day, 1);
  assert.equal(C.monthNumber("2026-12-25", D(2027, 1, 24)), 1); assert.equal(C.monthNumber("2026-12-25", D(2027, 1, 25)), 2);
});
test("every start date: months join with no gap or overlap, weeks cover every day", () => {
  for (let k = 0; k < 366; k++) {
    const s = C.dateKey(C.addDays(D(2027, 1, 1), k));
    for (let n = 1; n < 26; n++) {
      const a = C.month(s, n, D(2027, 1, 1)), b = C.month(s, n + 1, D(2027, 1, 1));
      assert.equal(C.dateKey(C.addDays(a.last, 1)), C.dateKey(b.first), s + " " + n);
      assert.equal(a.weeks.reduce((x, w) => x + w.len, 0), a.days);
      assert.ok(a.days >= 28 && a.days <= 31, s + " " + n + " " + a.days);
      assert.equal(C.monthNumber(s, a.first), n); assert.equal(C.monthNumber(s, a.last), n);
    }
  }
});
test("daily goal states", () => {
  const g = goal({ target: 5, min: 2 }), at = v => C.goalNow(doc({ logs: { "2026-12-25": { a: v } } }), g, C.month("2026-12-25", 1, D(2026, 12, 25))).state;
  assert.deepEqual([0, 1, 2, 5, 9].map(at), ["none", "some", "min", "done", "done"]);
});
test("weekly goal: grace first, then behind, daily rate reaches the target", () => {
  const g = goal({ cadence: "weekly", target: 14 }), p = d => C.goalNow(doc(), g, C.month("2026-12-25", 1, D(2026, 12, d)));
  assert.equal(p(27).state, "ontrack"); assert.equal(p(28).state, "behind"); assert.ok(p(28).perDay * p(28).left >= 14);
});
test("day states, comeback and reserve days", () => {
  const d = doc({ logs: { "2026-12-25": { a: 1 }, "2026-12-28": { a: 1 }, "2026-12-30": { a: 1 } }, days: { "2026-12-26": { zero: true }, "2026-12-29": { reserve: true } } });
  const now = D(2026, 12, 31), m = C.month(d.start, 1, now), x = C.monthDays(d, m, now);
  assert.deepEqual(plain(x.slice(0, 8).map(y => y.state)), ["full", "zero", "unlogged", "full", "reserve", "full", "open", "future"]);
  assert.ok(x[3].comeback); assert.ok(!x[5].comeback); assert.equal(C.reserves(d, m).left, 2);
});
test("active total keeps the days of a removed goal, ignores income", () => {
  const d = doc({ goals: [goal({ id: "m", kind: "money", cadence: "monthly" })], logs: { "2026-12-25": { gone: 1 }, "2026-12-26": { m: 500 } } });
  assert.equal(C.activeTotal(d), 1);
});
test("merge: both devices keep their changes, removals stay removed", () => {
  const base = doc({ logs: { "2026-12-25": { a: 1, b: 1 } } });
  const mine = doc({ logs: { "2026-12-25": { a: 2 }, "2026-12-26": { a: 1 } }, days: { "2026-12-27": { zero: true } } });
  const theirs = doc({ why: "w", logs: { "2026-12-25": { a: 1, b: 1, c: 4 } } });
  assert.deepEqual(plain(C.merge(base, mine, theirs)), doc({ why: "w", logs: { "2026-12-25": { a: 2, c: 4 }, "2026-12-26": { a: 1 } }, days: { "2026-12-27": { zero: true } } }));
  assert.deepEqual(plain(C.merge(base, base, theirs)), theirs);
});
