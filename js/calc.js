/* Khotwa — pure calculations. No DOM here.

   The data ("doc") is one object per person:
   { v: 2, start: "YYYY-MM-DD" | null, why: "", currency: "MAD",
     goals: [{ id, name, cadence: "daily"|"weekly"|"monthly", kind: "action"|"result"|"money",
               target, min, unit, focus, plan, created: "YYYY-MM-DD" }],
     logs: { "YYYY-MM-DD": { goalId: amount } },          // what was done that day
     days: { "YYYY-MM-DD": { zero: true } | { reserve: true } } }

   Personal month: starts on doc.start's day of the month and ends the day before the same
   date next month (20 Dec → 19 Jan). Started on the 29th–31st? Shorter months start on their last day.
   Weeks: 7-day blocks from the month's first day; the last block is shorter (1–3 days), with a
   proportional target. Every month and every week is a fresh start. */
window.KHCalc = (function () {
  const pad = n => String(n).padStart(2, "0");
  const dateKey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const fromKey = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
  const dayNum = d => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const clamp01 = x => Math.max(0, Math.min(1, x));
  const todayKey = (now = new Date()) => dateKey(now);

  const fmt = new Intl.NumberFormat("ar-MA");
  const num = n => fmt.format(n);

  /* ---------- Two devices ---------- */
  /* Three-way merge: what I changed since "base" wins, everything else comes from "theirs". */
  function merge(base, mine, theirs) {
    const diff = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
    const out = Object.assign({}, theirs);
    for (const k of ["v", "start", "why", "currency", "goals"]) if (diff(mine[k], base[k])) out[k] = mine[k];
    const keys = (...os) => [...new Set(os.flatMap(o => Object.keys(o || {})))];
    const pickMap = (b, m, t) => {
      const r = {};
      for (const k of keys(b, m, t)) {
        const v = diff((m || {})[k], (b || {})[k]) ? (m || {})[k] : (t || {})[k];
        if (v !== undefined) r[k] = v;
      }
      return r;
    };
    out.logs = {};
    for (const d of keys(base.logs, mine.logs, theirs.logs)) {
      const day = pickMap(base.logs[d], mine.logs[d], theirs.logs[d]);
      if (Object.keys(day).length) out.logs[d] = day;
    }
    out.days = pickMap(base.days, mine.days, theirs.days);
    return out;
  }

  /* Anything recorded yet? Until then the month can still move to the day goals are written. */
  const hasRecords = doc => Object.keys(doc.logs || {}).length > 0 || Object.keys(doc.days || {}).length > 0;

  /* ---------- Personal months ---------- */
  function monthStart(start, n) {
    const s = fromKey(start);
    const y = s.getFullYear(), m = s.getMonth() + (n - 1);
    const last = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(s.getDate(), last));
  }

  function monthNumber(start, now = new Date()) {
    const today = dayNum(now);
    let n = 1;
    while (dayNum(monthStart(start, n + 1)) <= today) n++;
    return n;
  }

  /* day: 1..days for the current month, days for a finished one, 0 for a future one. */
  function month(start, n, now = new Date()) {
    const first = monthStart(start, n), next = monthStart(start, n + 1);
    const days = dayNum(next) - dayNum(first);
    const idx = dayNum(now) - dayNum(first);
    const state = idx < 0 ? "future" : idx >= days ? "past" : "current";
    const day = state === "future" ? 0 : state === "past" ? days : idx + 1;
    const weeks = [];
    for (let s = 1; s <= days; s += 7) weeks.push({ k: weeks.length + 1, from: s, to: Math.min(s + 6, days), len: Math.min(7, days - s + 1) });
    return { n, first, last: addDays(next, -1), days, day, state, weeks,
      dateOf: i => dateKey(addDays(first, i - 1)) };
  }

  const weekOf = (mo, i) => mo.weeks.find(w => i >= w.from && i <= w.to) || mo.weeks[0];

  /* ---------- Logs ---------- */
  const amountOn = (doc, key, id) => Number(((doc.logs || {})[key] || {})[id]) || 0;
  function sumRange(doc, mo, id, from, to) {
    let s = 0;
    for (let i = from; i <= to; i++) s += amountOn(doc, mo.dateOf(i), id);
    return s;
  }
  const isAction = g => g.kind === "action";

  /* Target of a goal for one week. Weekly targets shrink for a short last week;
     income and monthly results get weekly checkpoints in proportion to the days. */
  function weekTarget(g, mo, w) {
    if (g.cadence === "weekly") return w.len === 7 ? g.target : Math.max(1, Math.round(g.target * w.len / 7));
    if (g.cadence === "daily") return g.target * w.len;
    return g.target * w.len / mo.days;
  }

  /* Where one goal stands in its own period on day i.
     expected only counts finished days, so today's work is always a gain, never a debt.
     A grace period (first 3 days of a week, first 4 of a month) and a tolerance band keep
     "behind" for real gaps only. */
  function goalNow(doc, g, mo, i = mo.day) {
    if (g.cadence === "daily") {
      const amt = amountOn(doc, mo.dateOf(i), g.id);
      const state = amt >= g.target ? "done" : g.min && amt >= g.min ? "min" : amt > 0 ? "some" : "none";
      return { period: "day", done: amt, target: g.target, state, pct: clamp01(amt / g.target) };
    }
    if (g.cadence === "weekly") {
      const w = weekOf(mo, i), target = weekTarget(g, mo, w);
      return judge({ period: "week", week: w, done: sumRange(doc, mo, g.id, w.from, i), target,
        dayIn: i - w.from + 1, len: w.len, left: w.to - i + 1, grace: 3, band: 0.15 });
    }
    return judge({ period: "month", done: sumRange(doc, mo, g.id, 1, i), target: g.target,
      dayIn: i, len: mo.days, left: mo.days - i + 1, grace: 4, band: 0.1 });
  }

  function judge(p) {
    p.pct = clamp01(p.done / p.target);
    p.expected = p.target * (p.dayIn - 1) / p.len;
    const tol = Math.max(1, p.target * p.band);
    if (p.done >= p.target) p.state = "done";
    else if (p.dayIn > p.grace && p.done + tol < p.expected) p.state = "behind";
    else if (p.dayIn > 1 && p.done >= p.expected + tol) p.state = "ahead";
    else p.state = "ontrack";
    p.need = Math.max(0, p.target - p.done);                       // still to do in this period
    p.perDay = p.left > 0 ? Math.ceil(p.need / p.left) : p.need;    // the recalculated daily rate
    p.gap = Math.max(0, Math.ceil(p.expected - p.done));            // how far below the line, in tasks
    p.lead = Math.max(0, Math.floor(p.done - p.expected));          // how far above it
    return p;
  }

  /* ---------- Days ---------- */
  /* State of one day, judged by that day alone:
     full = every daily action goal met (or, with no daily goals, any action done)
     active = something done, or a daily minimum met · zero = he marked "nothing today"
     reserve = a reserve day he spent · unlogged = past day with nothing recorded
     open = today with nothing yet · future. */
  function dayInfo(doc, mo, i, now = new Date()) {
    const key = mo.dateOf(i), tk = todayKey(now);
    const mark = (doc.days || {})[key] || {};
    const actions = (doc.goals || []).filter(isAction);
    const dailies = actions.filter(g => g.cadence === "daily");
    const any = actions.some(g => amountOn(doc, key, g.id) > 0);
    const ratio = dailies.length
      ? dailies.reduce((s, g) => s + clamp01(amountOn(doc, key, g.id) / g.target), 0) / dailies.length
      : any ? 1 : 0;
    const allMet = dailies.length > 0 && dailies.every(g => amountOn(doc, key, g.id) >= g.target);
    let state;
    if (key > tk) state = "future";
    else if (mark.reserve) state = "reserve";
    else if (allMet || (!dailies.length && any)) state = "full";
    else if (any) state = "active";
    else if (mark.zero) state = "zero";
    else state = key === tk ? "open" : "unlogged";
    return { i, key, state, ratio, active: state === "full" || state === "active" };
  }

  function monthDays(doc, mo, now = new Date()) {
    const out = [];
    for (let i = 1; i <= mo.days; i++) out.push(dayInfo(doc, mo, i, now));
    // A comeback day: active after at least one day without action (reserve days are not gaps).
    for (let i = 1; i < out.length; i++) {
      if (!out[i].active) continue;
      let j = i - 1;
      while (j >= 0 && out[j].state === "reserve") j--;
      if (j >= 0 && (out[j].state === "zero" || out[j].state === "unlogged")) out[i].comeback = true;
    }
    return out;
  }

  const RESERVES = 3; // reserve days per personal month: a design choice, not a research number
  function reserves(doc, mo) {
    let used = 0;
    for (let i = 1; i <= mo.days; i++) if (((doc.days || {})[mo.dateOf(i)] || {}).reserve) used++;
    return { total: RESERVES, used, left: Math.max(0, RESERVES - used) };
  }

  /* Active days ever: a running total that never goes back to zero. */
  function activeTotal(doc) {
    // A removed goal's days still count, so only goals known to be results or income are left out.
    const tracked = new Set((doc.goals || []).filter(g => !isAction(g)).map(g => g.id));
    return Object.values(doc.logs || {}).filter(l => Object.entries(l).some(([id, a]) => !tracked.has(id) && a > 0)).length;
  }

  /* ---------- Scores for the rings ---------- */
  function scores(doc, mo, i = mo.day) {
    const actions = (doc.goals || []).filter(isAction);
    const dailies = actions.filter(g => g.cadence === "daily");
    const w = weekOf(mo, i);
    const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
    const dayPct = (g, k) => clamp01(amountOn(doc, mo.dateOf(k), g.id) / g.target);
    const today = dailies.length ? avg(dailies.map(g => dayPct(g, i))) : null;
    const weekPart = g => {
      if (g.cadence === "daily") { let s = 0; for (let k = w.from; k <= w.to; k++) s += dayPct(g, k); return s / w.len; }
      if (g.cadence === "weekly") return clamp01(sumRange(doc, mo, g.id, w.from, w.to) / weekTarget(g, mo, w));
      return null;
    };
    const monthPart = g => {
      if (g.cadence === "monthly") return clamp01(sumRange(doc, mo, g.id, 1, mo.days) / g.target);
      if (g.cadence === "daily") { let s = 0; for (let k = 1; k <= mo.days; k++) s += dayPct(g, k); return s / mo.days; }
      return mo.weeks.reduce((s, x) => s + clamp01(sumRange(doc, mo, g.id, x.from, x.to) / weekTarget(g, mo, x)) * x.len, 0) / mo.days;
    };
    const wk = actions.map(weekPart).filter(x => x != null);
    return { today, week: wk.length ? avg(wk) : null, month: avg(actions.map(monthPart)),
      weekPace: (i - w.from) / w.len, monthPace: (i - 1) / mo.days, wk: w };
  }

  /* Overall word for the month, with the same grace period and tolerance band. */
  function overall(sc, mo) {
    if (mo.state !== "current" || mo.day <= 4) return "ontrack";
    const d = sc.month - sc.monthPace;
    return d >= 0.1 ? "ahead" : d <= -0.1 ? "behind" : "ontrack";
  }

  return { num, merge, hasRecords, dateKey, fromKey, addDays, todayKey, monthStart, monthNumber, month, weekOf, amountOn, sumRange,
    weekTarget, goalNow, dayInfo, monthDays, reserves, activeTotal, scores, overall, RESERVES };
})();
