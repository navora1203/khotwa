/* Khotwa — pure calculations: pace, scores, status, streak. No DOM here. */
window.KHCalc = (function () {
  const pad = n => String(n).padStart(2, "0");
  const ymOf = d => d.getFullYear() + "-" + pad(d.getMonth() + 1);
  const dateKey = d => ymOf(d) + "-" + pad(d.getDate());
  const daysIn = ym => { const [y, m] = ym.split("-").map(Number); return new Date(y, m, 0).getDate(); };
  const shiftYm = (ym, delta) => { const [y, m] = ym.split("-").map(Number); return ymOf(new Date(y, m - 1 + delta, 1)); };
  const clamp01 = x => Math.max(0, Math.min(1, x));

  /* Day of the month we are judging: today for the current month, the last day for past months, 0 for future ones. */
  function dayFor(ym, now = new Date()) {
    const cur = ymOf(now);
    if (ym === cur) return now.getDate();
    return ym < cur ? daysIn(ym) : 0;
  }

  /* Where you should be (0..1). The line starts on the day you started the month. */
  function pace(ym, startDay = 1, now = new Date()) {
    const dim = daysIn(ym), day = dayFor(ym, now);
    if (day === 0) return 0;
    const s = Math.min(Math.max(1, startDay), dim);
    if (day < s) return 0;
    return clamp01((day - s + 1) / (dim - s + 1));
  }

  const goalPct = g => g.target > 0 ? clamp01((Number(g.value) || 0) / g.target) : 0;
  const avg = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;

  function scores(goals) {
    const actions = goals.filter(g => g.kind === "action");
    const results = goals.filter(g => g.kind === "result");
    const money = goals.filter(g => g.kind === "money");
    const mTarget = money.reduce((s, g) => s + g.target, 0);
    const mValue = money.reduce((s, g) => s + (Number(g.value) || 0), 0);
    return {
      exec: avg(actions.map(goalPct)),
      res: avg(results.map(goalPct)),
      money: mTarget ? clamp01(mValue / mTarget) : 0,
      moneyValue: mValue, moneyTarget: mTarget,
      actionsHit: actions.filter(g => goalPct(g) >= 1).length,
      counts: { actions: actions.length, results: results.length, money: money.length }
    };
  }

  /* "ahead" | "ontrack" | "behind" — a little tolerance so day-to-day noise doesn't flip it. */
  function status(value, paceValue) {
    const d = value - paceValue;
    if (d >= 0.05) return "ahead";
    if (d >= -0.03) return "ontrack";
    return "behind";
  }

  /* Streak: days on which any goal moved. Up to 2 quiet days in a row are forgiven; a 3rd breaks it.
     Today not being logged yet never breaks the streak. `moved` is a Set of "YYYY-MM-DD". */
  function streak(moved, now = new Date()) {
    let count = 0, gap = 0;
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (!moved.has(dateKey(d))) d.setDate(d.getDate() - 1); // today is still open
    for (let i = 0; i < 3660; i++) {
      if (moved.has(dateKey(d))) { count++; gap = 0; }
      else if (++gap >= 3) break;
      d.setDate(d.getDate() - 1);
    }
    return count;
  }

  /* Series for the chart: one point per day from startDay to the judged day, carrying values forward. */
  function series(ym, startDay, snapshots, now = new Date()) {
    const last = dayFor(ym, now);
    const exec = [], res = [];
    let e = 0, r = 0, any = false;
    for (let day = Math.max(1, startDay); day <= last; day++) {
      const s = snapshots[ym + "-" + pad(day)];
      if (s) { e = s.exec; r = s.res; any = true; }
      exec.push([day, e]); res.push([day, r]);
    }
    return { exec, res, any };
  }

  /* ---------- 30-day cycles ----------
     Cycle 1 starts on the day the account was created (that whole day counts as day 1).
     A new day starts at midnight; every cycle is exactly 30 days. */
  const CYCLE = 30;
  const dayNum = d => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

  function cycleNumber(startAt, now = new Date()) {
    const idx = dayNum(now) - dayNum(new Date(startAt));
    return idx < 0 ? 1 : Math.floor(idx / CYCLE) + 1;
  }

  /* Everything the screen needs about cycle n. day: 1..30 for the current cycle,
     30 for a finished one, 0 for one that hasn't started. */
  function cycle(startAt, n, now = new Date()) {
    const s = new Date(startAt);
    const first = addDays(new Date(s.getFullYear(), s.getMonth(), s.getDate()), (n - 1) * CYCLE);
    const last = addDays(first, CYCLE - 1);
    const idx = dayNum(now) - dayNum(first);
    const state = idx < 0 ? "future" : idx >= CYCLE ? "past" : "current";
    const day = state === "future" ? 0 : state === "past" ? CYCLE : idx + 1;
    return { n, first, last, day, days: CYCLE, state, pace: day / CYCLE,
      dateOf: d => dateKey(addDays(first, d - 1)) };
  }

  /* Chart series for a cycle: one point per day up to today, carrying values forward. */
  function cycleSeries(cy, snapshots) {
    const exec = [], res = [];
    let e = 0, r = 0, any = false;
    for (let d = 1; d <= cy.day; d++) {
      const s = snapshots[cy.dateOf(d)];
      if (s) { e = s.exec; r = s.res; any = true; }
      exec.push([d, e]); res.push([d, r]);
    }
    return { exec, res, any };
  }

  return { ymOf, dateKey, daysIn, shiftYm, dayFor, pace, goalPct, scores, status, streak, series,
    CYCLE, cycleNumber, cycle, cycleSeries };
})();
