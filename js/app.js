/* Khotwa — main screen: Today and Tracking. */
(function () {
  const { store, cloudReady } = KHStore;
  const C = KHCalc;
  const root = document.getElementById("app");
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = n => C.num(Math.round(n * 10) / 10);
  const pct = x => C.num(Math.round(x * 100)) + "%";
  const fmtDay = d => new Intl.DateTimeFormat("ar-MA", { day: "numeric", month: "long" }).format(d);
  const fmtLong = k => new Intl.DateTimeFormat("ar-MA", { weekday: "long", day: "numeric", month: "long" }).format(C.fromKey(k));
  const days_ = n => n === 1 ? "نهار واحد" : n === 2 ? "يومين" : num(n) + (n >= 3 && n <= 10 ? " أيام" : " يوم");
  const PERIOD = { day: "اليوم", week: "هاد السيمانة", month: "هاد الشهر" };

  const state = { doc: null, user: null, n: 1, current: 1,
    tab: localStorage.getItem("kh_tab") === "track" ? "track" : "today", pick: null, day: C.todayKey() };

  /* ---------- Boot ---------- */
  async function boot() {
    let s;
    try { s = await store.init(); } catch (e) { console.error(e); offline(); return; }
    state.user = s.user;
    if (store.mode === "cloud" && !state.user) { location.replace("auth.html?mode=login"); return; }
    try { state.doc = await store.load(); }
    catch (e) { console.error(e); offline(); return; }
    if (state.doc.start) state.current = state.n = C.monthNumber(state.doc.start);
    render();
    setupAccount();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", () => dirty ? flush() : refresh());
    if (store.dirty) { dirty = true; retry(); }
    // The page left open past midnight: move to the new day by itself.
    setInterval(() => { if (C.todayKey() !== state.day && !dlg.open) newDay(); }, 20000);
  }

  function offline() {
    root.innerHTML = `<section class="card empty"><h2>ما قدرتش نجيب البيانات ديالك</h2><p>شوف الكونيكسيون وعاود.</p><button type="button" class="btn btn-primary" id="again">عاود</button></section>`;
    root.querySelector("#again").addEventListener("click", () => location.reload());
  }

  function newDay() {
    const onCurrent = state.n === state.current;
    if (state.doc.start) state.current = C.monthNumber(state.doc.start);
    if (onCurrent && state.n !== state.current) { state.n = state.current; state.pick = null; }
    render();
  }

  /* Coming back to the tab (e.g. after logging on the phone): load the latest copy. */
  async function refresh() {
    if (document.visibilityState !== "visible") { if (dirty) flush(); return; }
    if (dirty) { newDay(); flush(); return; }
    if (saving) return;
    const v = version;
    try {
      const d = await store.load();
      if (v !== version) return;          // he tapped while it was loading
      state.doc = d; newDay();
    } catch (e) { newDay(); /* keep what is on screen */ }
  }

  /* ---------- Saving (batched, so several taps make one save) ---------- */
  let saveTimer = null, saving = false, dirty = false, version = 0;
  function changed() {
    version++; dirty = true;
    try { store.stash(state.doc); } catch (e) { console.error(e); }
    render();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 500);
  }

  function retry() { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 15000); }

  async function flush() {
    clearTimeout(saveTimer);
    if (saving) return;                   // the running save starts another one if needed
    saving = true;
    const v = version, sent = JSON.parse(JSON.stringify(state.doc));
    let ok = false;
    try {
      const saved = await store.save(sent);
      ok = true;
      const before = JSON.stringify(state.doc);
      state.doc = v === version ? saved : C.merge(sent, state.doc, saved);
      if (v === version) dirty = false; else store.stash(state.doc);
      if (JSON.stringify(state.doc) !== before && !dlg.open) newDay();
    } catch (e) {
      console.error(e);
      toast("محفوظ فهاد الجهاز. غادي يتسجل فالحساب ملي ترجع الكونيكسيون.");
    }
    saving = false;
    if (!ok) retry(); else if (dirty) saveTimer = setTimeout(flush, 500);
  }

  function addAmount(key, goalId, delta) {
    const logs = state.doc.logs;
    const day = logs[key] || (logs[key] = {});
    const v = Math.max(0, Math.round(((Number(day[goalId]) || 0) + delta) * 100) / 100);
    if (v > 0) day[goalId] = v; else delete day[goalId];
    if (!Object.keys(day).length) delete logs[key];
    if (v > 0 && state.doc.days[key]) delete state.doc.days[key];   // doing something clears "nothing" / "reserve"
    changed();
  }

  function setMark(key, mark) {
    const days = state.doc.days;
    if (mark && !(days[key] && days[key][mark])) days[key] = { [mark]: true };
    else delete days[key];
    changed();
  }

  /* ---------- Small pieces ---------- */
  function ring(cls, value, label, sub, marker) {
    const off = 100 - Math.round(value * 100);
    let dot = "";
    if (marker != null && marker > 0) {
      const a = marker * 2 * Math.PI;
      dot = `<circle class="marker" cx="${(50 + 42 * Math.cos(a)).toFixed(2)}" cy="${(50 + 42 * Math.sin(a)).toFixed(2)}" r="4.5"/>`;
    }
    return `
      <div class="ring ${cls}" role="img" aria-label="${esc(label)}: ${pct(value)}">
        <div class="ring-box">
          <svg viewBox="0 0 100 100" aria-hidden="true"><circle class="track" cx="50" cy="50" r="42" stroke-width="9" fill="none"/>
            <circle class="fill" cx="50" cy="50" r="42" stroke-width="9" fill="none" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${off}" stroke-linecap="round"/>${dot}</svg>
          <span class="val">${pct(value)}</span>
        </div>
        <b>${esc(label)}</b><small>${esc(sub)}</small>
      </div>`;
  }

  const unit = g => g.unit ? " " + esc(g.unit) : "";

  /* One line per goal. "Behind" names the gap in tasks and the next step, never the person. */
  function goalMsg(g, p) {
    if (g.kind === "money") return p.state === "done" ? "وصلتي للهدف ديال الشهر ✓" : `باقي ${num(p.need)}${unit(g)} فـ${days_(p.left)}.`;
    if (g.kind === "result") return `${num(p.done)} من ${num(p.target)}${unit(g)} ${PERIOD[p.period]}. كيتتبع بلا نقطة.`;
    if (g.cadence === "daily") {
      if (p.state === "done") return "تدار اليوم ✓";
      if (p.state === "min") return `الحد الأدنى تدار ✓ زيد إلا قدرتي (باقي ${num(g.target - p.done)}).`;
      if (p.state === "some") return `باقي ${num(g.target - p.done)}${unit(g)} اليوم.`;
      return g.min ? `نهار صعيب؟ ${num(g.min)} كافيين باش ما تحبسش.` : `${num(g.target)}${unit(g)} اليوم.`;
    }
    if (p.state === "done") return `تدار ${PERIOD[p.period]} ✓`;
    if (p.state === "behind") return `ناقص ${num(p.gap)} على الخط. باش توصل: ${num(p.perDay)} فالنهار، باقي ${days_(p.left)}.`;
    if (p.state === "ahead") return `سابق الخط بـ${num(p.lead)}. خلي نفس الإيقاع، هادا هو الالتزام.`;
    return `باقي ${num(p.need)}${unit(g)} فـ${days_(p.left)}.`;
  }

  /* The coaching line under his own "why": one concrete thing, from his own numbers. */
  function coachLine(doc, mo, days) {
    const i = mo.day, todayInfo = days[i - 1];
    if (todayInfo && todayInfo.comeback) return "نهار الرجعة ✓ رجعتي بعد الوقفة.";
    const actions = doc.goals.filter(g => g.kind === "action");
    const ordered = [...actions.filter(g => g.focus), ...actions.filter(g => !g.focus)];
    for (const g of ordered) {
      if (g.cadence === "daily") continue;
      const p = C.goalNow(doc, g, mo, i);
      if (p.state === "behind") return `${esc(g.name)}: ${num(p.done)} من ${num(p.target)} ${PERIOD[p.period]}. خطوة اليوم: ${num(p.perDay)}${unit(g)}.`;
    }
    const dailies = actions.filter(g => g.cadence === "daily");
    const dailyDone = dailies.filter(g => C.amountOn(doc, mo.dateOf(i), g.id) >= g.target).length;
    if (dailies.length && dailyDone === dailies.length) return "اليوميات كاملين تدارو اليوم ✓";
    for (const g of ordered) {
      if (g.cadence === "daily") continue;
      const p = C.goalNow(doc, g, mo, i);
      if (p.state === "ahead") return `${esc(g.name)}: سابق الخط بـ${num(p.lead)}. ماشي وقت الراحة، هادا وقت تثبت الإيقاع.`;
    }
    if (dailies.length) return `اليوم: ${num(dailyDone)} من ${num(dailies.length)} ديال اليوميات تدارو.`;
    return "سجّل أول خطوة ديال اليوم.";
  }

  /* ---------- Render ---------- */
  function render() {
    const doc = state.doc;
    state.day = C.todayKey();
    const back = focusSelector();
    document.getElementById("edit").hidden = !doc.goals.length;
    const localBar = store.mode === "local"
      ? `<div class="local-bar"><span>💾 محفوظ غير فهاد الجهاز.</span>${cloudReady ? `<a href="auth.html?mode=login">دخل للحساب</a>` : ""}</div>` : "";

    if (!doc.start || !doc.goals.length) {
      root.innerHTML = `
        <div class="month-nav"><div class="cycle-title"><h1>${esc(fmtDay(new Date()))}</h1></div></div>
        ${localBar}
        <section class="card empty">
          <div class="empty-ico" aria-hidden="true">✍️</div>
          <h2>الشهر ديالك باقي ما بداش</h2>
          <p>كيبدا النهار لي كتكتب فيه الأهداف ديالك، وكيسالي فنفس التاريخ فالشهر الجاي.</p>
          <a class="btn btn-primary" href="start.html">كتب الأهداف ديالي</a>
        </section>`;
      return;
    }

    const mo = C.month(doc.start, state.n);
    const cur = mo.state === "current";
    const days = C.monthDays(doc, mo);
    const res = C.reserves(doc, mo);
    const wk = C.weekOf(mo, mo.day || 1);
    const sub = cur ? `النهار ${num(mo.day)} من ${num(mo.days)} · السيمانة ${num(wk.k)}` : "سالا";
    const nav = `
      <div class="month-nav">
        <button type="button" class="icon-btn" id="prevM" aria-label="الشهر لي فات" ${state.n <= 1 ? "disabled" : ""}><span class="arrow">‹</span></button>
        <div class="cycle-title"><h1>${esc(fmtDay(mo.first))} – ${esc(fmtDay(mo.last))}</h1><small>${esc(sub)}</small></div>
        <button type="button" class="icon-btn" id="nextM" aria-label="الشهر الجاي" ${state.n >= state.current ? "disabled" : ""}><span class="arrow">›</span></button>
      </div>`;
    const activeMonth = days.filter(d => d.active).length;
    const strip = `
      <div class="strip">
        <span><b>${num(activeMonth)}</b> نهار نشيط هاد الشهر</span>
        <span><b>${num(C.activeTotal(doc))}</b> فالمجموع</span>
        <span class="res" title="أيام احتياط"><b>${num(res.left)}</b> من ${num(res.total)} احتياط</span>
      </div>`;
    const tabs = `
      <div class="tabs" role="tablist">
        <button type="button" role="tab" data-tab="today" aria-selected="${state.tab === "today"}">اليوم</button>
        <button type="button" role="tab" data-tab="track" aria-selected="${state.tab === "track"}">التتبع</button>
      </div>`;

    const body = state.tab === "track" ? trackView(doc, mo, days, res) : todayView(doc, mo, days, res, cur);
    root.innerHTML = `${nav}${localBar}${strip}${tabs}${body}`;
    bind(mo);
    if (back) { const el = root.querySelector(back); if (el) el.focus({ preventScroll: true }); }
  }

  /* The screen is redrawn after every tap: remember which button had the keyboard focus. */
  function focusSelector() {
    const el = document.activeElement;
    if (!el || !root.contains(el)) return "";
    if (el.id) return "#" + el.id;
    return ["add", "d", "ask", "mark", "key", "tab", "day"].filter(k => k in el.dataset)
      .map(k => `[data-${k}="${CSS.escape(el.dataset[k])}"]`).join("");
  }

  function todayView(doc, mo, days, res, cur) {
    const i = mo.day;
    if (!cur) return `<section class="card"><p>هاد الشهر سالا. شوف "التتبع" باش تشوف كيفاش داز.</p></section>`;
    const key = mo.dateOf(i);
    const sc = C.scores(doc, mo, i);
    const word = C.overall(sc, mo);
    const pill = `<span class="pill ${word === "behind" ? "pill-warn" : word === "ahead" ? "pill-ahead" : "pill-good"}">${word === "behind" ? "تحت الخط" : word === "ahead" ? "فوق الخط" : "فالخط"}</span>`;

    const coach = `
      <section class="card coach">
        ${doc.why ? `<p class="why-q">«${esc(doc.why)}»</p>` : `<p class="why-q muted"><a href="start.html">زيد "علاش" ديالك</a> باش تبان ليك هنا كل نهار.</p>`}
        <p class="coach-line">${coachLine(doc, mo, days)}</p>
        <div class="pace-meta">${pill}<small>${mo.days === i ? "آخر نهار فالشهر" : `باقي ${days_(mo.days - i)} فالشهر`}</small></div>
      </section>`;

    const focus = doc.goals.find(g => g.focus && g.kind === "action");
    const focusCard = focus ? (() => {
      const p = C.goalNow(doc, focus, mo, i);
      return `<section class="card focus-card">
        <small>🎯 التركيز ديال هاد السيمانة</small>
        <p><b>${focus.plan ? `من بعد ${esc(focus.plan)}، ` : ""}${esc(focus.name)}</b></p>
        <small>${goalMsg(focus, p)}</small>
      </section>`;
    })() : "";

    const rings = `
      <section class="rings">
        ${sc.today != null ? ring("ring-exec", sc.today, "اليوم", "اليوميات") : ""}
        ${sc.week != null ? ring("ring-money", sc.week, "السيمانة", C.weekOf(mo, i).to === i ? "آخر نهار" : `باقي ${days_(C.weekOf(mo, i).to - i)}`, sc.weekPace) : ""}
        ${ring("ring-res", sc.month, "الشهر", "الأفعال كاملين", sc.monthPace)}
      </section>`;

    const groups = [
      ["daily", "كل نهار", g => g.kind === "action" && g.cadence === "daily"],
      ["weekly", "هاد السيمانة", g => g.kind === "action" && g.cadence === "weekly"],
      ["monthly", "هاد الشهر", g => g.kind === "action" && g.cadence === "monthly"],
      ["tracked", "كيتتبعو بلا نقطة", g => g.kind !== "action"]
    ].map(([id, title, f]) => {
      const list = doc.goals.filter(f);
      if (!list.length) return "";
      return `<section class="card goals"><h2 class="card-t">${title}</h2><ul class="goal-list">${list.map(g => goalRow(doc, g, mo, i, key)).join("")}</ul></section>`;
    }).join("");

    const anyToday = doc.goals.some(g => g.kind === "action" && C.amountOn(doc, key, g.id) > 0);
    const mark = doc.days[key] || {};
    const hard = anyToday ? "" : `
      <section class="card hard">
        <h2 class="card-t">نهار صعيب؟</h2>
        <p class="muted">${doc.goals.some(g => g.min) ? "دير الحد الأدنى إلا قدرتي. وإلا لا، هادو كيخليو السجل صادق:" : "هادو كيخليو السجل صادق:"}</p>
        <div class="hard-btns">
          <button type="button" class="btn btn-ghost btn-sm" data-mark="zero" aria-pressed="${!!mark.zero}">${mark.zero ? "✓ " : ""}ما درت والو اليوم</button>
          <button type="button" class="btn btn-ghost btn-sm" data-mark="reserve" aria-pressed="${!!mark.reserve}" ${!mark.reserve && !res.left ? "disabled" : ""}>${mark.reserve ? "✓ " : ""}استعمل يوم احتياط (باقي ${num(res.left)})</button>
        </div>
      </section>`;

    return `${coach}${focusCard}${rings}${groups}${hard}`;
  }

  function goalRow(doc, g, mo, i, key) {
    const p = C.goalNow(doc, g, mo, i);
    const todayAmt = C.amountOn(doc, key, g.id);
    const big = g.target >= 50;
    const marker = p.expected != null && p.state !== "done" ? `<b style="inset-inline-start:${Math.min(100, Math.round(p.expected / p.target * 100))}%"></b>` : "";
    const extra = g.kind === "money" ? (() => {
      const w = C.weekOf(mo, i);
      return ` · هاد السيمانة: ${num(C.sumRange(doc, mo, g.id, w.from, i))} من ${num(Math.round(C.weekTarget(g, mo, w)))}`;
    })() : (g.cadence !== "daily" && todayAmt ? ` · اليوم: ${num(todayAmt)}` : "");
    return `
      <li class="goal st-${p.state}" data-goal="${esc(g.id)}">
        <div class="g-top">
          <span class="g-name">${esc(g.name)}</span>
          <span class="g-num">${num(p.done)} / ${num(p.target)}${unit(g)}</span>
        </div>
        <div class="g-bar" aria-hidden="true"><i style="width:${Math.round(p.pct * 100)}%"></i>${marker}</div>
        <p class="g-msg">${goalMsg(g, p)}${extra}</p>
        <div class="g-btns">
          <button type="button" class="step" ${big ? "data-ask" : "data-add"}="${esc(g.id)}" data-d="-1" aria-label="نقص من ${esc(g.name)}" ${todayAmt > 0 ? "" : "disabled"}>−</button>
          ${big ? `<button type="button" class="step plus wide" data-ask="${esc(g.id)}" data-d="1">+ زيد</button>`
                : `<button type="button" class="step plus" data-add="${esc(g.id)}" data-d="1" aria-label="زيد 1 فـ${esc(g.name)}">+1</button>`}
        </div>
      </li>`;
  }

  /* ---------- Tracking ---------- */
  const DAY_WORD = { full: "كامل", active: "نشيط", zero: "ما تدار والو", reserve: "يوم احتياط", unlogged: "ما تسجلش", open: "اليوم، باقي", future: "" };

  function trackView(doc, mo, days, res) {
    const count = s => days.filter(d => d.state === s).length;
    const bars = days.map(d => {
      const h = d.state === "future" ? 0 : d.state === "full" ? 100 : d.state === "active" ? Math.max(18, Math.round(d.ratio * 100)) : d.state === "reserve" ? 40 : 10;
      const can = d.state !== "future";
      return `<button type="button" class="bar bar-${d.state} ${state.pick === d.i ? "picked" : ""} ${d.comeback ? "comeback" : ""}" data-day="${d.i}" ${can ? "" : "disabled"}
        aria-label="${esc(fmtLong(d.key))}: ${DAY_WORD[d.state]}${d.comeback ? "، نهار الرجعة" : ""}"><i style="height:${h}%"></i><span>${num(d.i)}</span></button>`;
    }).join("");

    const legend = `
      <div class="bar-sum">
        <span class="s-full">■ ${num(count("full"))} كامل</span>
        <span class="s-active">■ ${num(count("active"))} نشيط</span>
        <span class="s-zero">■ ${num(count("zero"))} والو</span>
        <span class="s-reserve">■ ${num(count("reserve"))} احتياط</span>
        <span class="s-unlogged">□ ${num(count("unlogged"))} ما تسجلش</span>
      </div>`;

    const pick = days.find(d => d.i === state.pick);
    const editor = pick ? dayEditor(doc, mo, pick, res) : `<p class="bar-hint">ضغط على شي نهار باش تشوفو ولا تسجل فيه داكشي لي نسيتي.</p>`;

    const lastWeek = mo.state === "current" ? C.weekOf(mo, mo.day).k : mo.weeks.length;
    const weeks = mo.weeks.filter(w => w.k <= lastWeek).map(w => {
      const lines = doc.goals.map(g => {
        if (g.cadence === "daily" && g.kind === "action") {
          let met = 0; for (let k = w.from; k <= Math.min(w.to, mo.day); k++) if (C.amountOn(doc, mo.dateOf(k), g.id) >= g.target) met++;
          return `<li>${esc(g.name)}: ${num(met)} من ${days_(w.len)} ${met >= w.len ? "✓" : ""}</li>`;
        }
        const sum = C.sumRange(doc, mo, g.id, w.from, w.to);
        const t = C.weekTarget(g, mo, w);
        const ok = g.kind === "action" && g.cadence === "weekly" && sum >= t;
        const tgt = g.cadence === "weekly" ? ` من ${num(t)}` : g.kind === "money" ? ` (النقطة: ${num(Math.round(t))})` : "";
        return `<li>${esc(g.name)}: ${num(sum)}${tgt}${unit(g)} ${ok ? "✓" : ""}</li>`;
      }).join("");
      return `<div class="week"><b>السيمانة ${num(w.k)}</b> <small>${esc(fmtDay(C.fromKey(mo.dateOf(w.from))))} – ${esc(fmtDay(C.fromKey(mo.dateOf(w.to))))}</small><ul>${lines}</ul></div>`;
    }).join("");

    const totals = doc.goals.map(g => {
      const sum = C.sumRange(doc, mo, g.id, 1, mo.days);
      const t = g.cadence === "monthly" ? g.target : g.cadence === "daily" ? g.target * mo.days : mo.weeks.reduce((s, w) => s + C.weekTarget(g, mo, w), 0);
      return `<li><span>${esc(g.name)}</span><b>${num(sum)} / ${num(t)}${unit(g)}</b></li>`;
    }).join("");

    return `
      <section class="card track-card">
        <h2 class="card-t">نهار بنهار</h2>
        ${legend}
        <div class="bars" style="--n:${days.length}">${bars}</div>
        ${editor}
      </section>
      <section class="card"><h2 class="card-t">السيمانات</h2><div class="weeks">${weeks}</div></section>
      <section class="card"><h2 class="card-t">المجموع ديال الشهر</h2><ul class="totals">${totals}</ul></section>`;
  }

  function dayEditor(doc, mo, d, res) {
    const key = d.key, mark = doc.days[key] || {};
    const rows = doc.goals.map(g => {
      const a = C.amountOn(doc, key, g.id), big = g.target >= 50;
      return `<li><span>${esc(g.name)}</span>
        <span class="ed"><button type="button" class="step" ${big ? "data-ask" : "data-add"}="${esc(g.id)}" data-key="${key}" data-d="-1" ${a > 0 ? "" : "disabled"} aria-label="نقص">−</button>
        <b>${num(a)}</b>
        ${big ? `<button type="button" class="step plus" data-ask="${esc(g.id)}" data-key="${key}" data-d="1" aria-label="زيد">+</button>`
              : `<button type="button" class="step plus" data-add="${esc(g.id)}" data-key="${key}" data-d="1" aria-label="زيد 1">+1</button>`}</span></li>`;
    }).join("");
    const any = doc.goals.some(g => g.kind === "action" && C.amountOn(doc, key, g.id) > 0);
    return `
      <div class="day-ed bd-${d.state}">
        <b>${esc(fmtLong(key))}</b>
        <span>${DAY_WORD[d.state]}${d.comeback ? " · نهار الرجعة ✓" : ""}</span>
        <ul>${rows}</ul>
        ${any ? "" : `<div class="hard-btns">
          <button type="button" class="btn btn-ghost btn-sm" data-mark="zero" data-key="${key}" aria-pressed="${!!mark.zero}">${mark.zero ? "✓ " : ""}ما درت والو</button>
          <button type="button" class="btn btn-ghost btn-sm" data-mark="reserve" data-key="${key}" aria-pressed="${!!mark.reserve}" ${!mark.reserve && !res.left ? "disabled" : ""}>${mark.reserve ? "✓ " : ""}يوم احتياط</button>
        </div>`}
      </div>`;
  }

  /* ---------- Events ---------- */
  function bind(mo) {
    const q = s => root.querySelectorAll(s);
    const p = root.querySelector("#prevM"), n = root.querySelector("#nextM");
    if (p) p.addEventListener("click", () => { if (state.n > 1) { state.n--; state.pick = null; render(); } });
    if (n) n.addEventListener("click", () => { if (state.n < state.current) { state.n++; state.pick = null; render(); } });
    q("[data-tab]").forEach(b => b.addEventListener("click", () => { state.tab = b.dataset.tab; localStorage.setItem("kh_tab", state.tab); render(); }));
    const today = C.todayKey();
    q("[data-add]").forEach(b => b.addEventListener("click", () => addAmount(b.dataset.key || today, b.dataset.add, Number(b.dataset.d))));
    q("[data-ask]").forEach(b => b.addEventListener("click", () => askAmount(b.dataset.key || today, b.dataset.ask, Number(b.dataset.d))));
    q("[data-mark]").forEach(b => b.addEventListener("click", () => setMark(b.dataset.key || today, b.dataset.mark)));
    q(".bar[data-day]").forEach(b => b.addEventListener("click", () => {
      const d = Number(b.dataset.day); state.pick = state.pick === d ? null : d; render();
    }));
  }

  /* Amounts for big targets (income, pages…): type how much to add. */
  const dlg = document.getElementById("amountDialog");
  const form = document.getElementById("amountForm");
  let asking = null;
  function askAmount(key, goalId, sign) {
    const g = state.doc.goals.find(x => x.id === goalId); if (!g) return;
    asking = { key, goalId, sign };
    document.getElementById("amountLabel").textContent = sign < 0 ? "شحال تنقص؟" : "شحال زدتي؟";
    document.getElementById("amountOk").textContent = sign < 0 ? "نقص" : "زيد";
    document.getElementById("amountTitle").textContent = g.name + (key !== C.todayKey() ? " · " + fmtLong(key) : "");
    document.getElementById("amountUnit").textContent = g.unit || "";
    const inp = document.getElementById("amountValue"); inp.value = "";
    dlg.showModal(); inp.focus();
  }
  form.addEventListener("submit", () => {
    const v = Number(document.getElementById("amountValue").value);
    if (asking && v > 0) addAmount(asking.key, asking.goalId, v * asking.sign);
    asking = null;
  });
  document.getElementById("amountCancel").addEventListener("click", () => { asking = null; dlg.close(); });

  function setupAccount() {
    const btn = document.getElementById("account");
    if (store.mode !== "cloud" || !state.user) return;
    const name = (state.user.user_metadata && state.user.user_metadata.full_name) || state.user.email || "?";
    btn.textContent = name.trim().charAt(0).toUpperCase();
    btn.setAttribute("aria-label", "الحساب");
    btn.hidden = false;
    const box = document.getElementById("accountDialog"), on = (id, f) => document.getElementById(id).addEventListener("click", f);
    document.getElementById("accMail").textContent = state.user.email || "";
    btn.addEventListener("click", () => box.showModal());
    on("accClose", () => box.close());
    on("accBackup", () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(state.doc, null, 2)], { type: "application/json" }));
      a.download = "khotwa-" + C.todayKey() + ".json"; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    on("accOut", async () => {
      if (dirty) await flush();
      if (dirty && !confirm("كاين شي حاجة باقي ما تسجلاتش فالحساب. إلا خرجتي غادي تمشي. تخرج؟")) return;
      clearTimeout(saveTimer);
      await store.signOut(); location.href = "auth.html";
    });
  }

  let toastTimer;
  function toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 4000);
  }

  boot();
})();
