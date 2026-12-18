/* Khotwa — dashboard */
(async function () {
  const { store, cloudReady } = KHStore;
  const C = KHCalc;
  const t = KH.t;
  const root = document.getElementById("app");
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pct = x => KH.num(Math.round(x * 100)) + "%";

  // n = the 30-day cycle on screen; current = today's cycle; startAt = when the account was created.
  const state = { n: 1, current: 1, startAt: new Date().toISOString(), month: null, snaps: {}, user: null };
  const openCats = new Set(JSON.parse(localStorage.getItem("kh_open") || "null") || []);
  let openInit = !localStorage.getItem("kh_open");

  /* ---------- Boot (called at the end of this file) ---------- */
  async function boot() {
    let session;
    try { session = await store.init(); } catch (e) { session = { mode: store.mode, user: null }; }
    state.user = session.user;
    if (store.mode === "cloud" && !state.user) { location.replace("auth.html?mode=login"); return; }
    if (session.startAt) state.startAt = session.startAt;
    state.current = state.n = C.cycleNumber(state.startAt);

    // Move a saved onboarding draft into today's cycle, once.
    try {
      const draft = JSON.parse(localStorage.getItem("kh_draft") || "null");
      if (draft && draft.saved && draft.goals && draft.goals.some(g => g.on)) {
        await store.importDraft(draft, state.current);
        localStorage.removeItem("kh_draft");
      }
    } catch (e) { console.error(e); }

    await load();
    KH.bindSwitch();
    document.addEventListener("kh:lang", render);
    setupAccount();
  }

  async function load() {
    try {
      [state.month, state.snaps] = await Promise.all([store.loadCycle(state.n), store.snapshots()]);
    } catch (e) { console.error(e); toast(t("app.saveErr")); state.month = null; }
    render();
  }

  /* ---------- Helpers ---------- */
  function rangeLabel(cy) {
    const f = new Intl.DateTimeFormat(KH.lang === "ar" ? "ar-MA" : KH.lang, { day: "numeric", month: "short" });
    return f.format(cy.first) + " – " + f.format(cy.last);
  }
  function curLabel(code) {
    const c = KH_CURRENCIES.find(x => x.code === code);
    return c ? (c.label[KH.lang] || c.label.en) : code;
  }
  const unitOf = g => g.unit === "$cur" ? curLabel(state.month.currency) : (g.unit || "");
  const fmtVal = (n, g) => KH.num(n) + (unitOf(g) ? " " + unitOf(g) : "");

  function ring(cls, value, label, sub, marker, aria) {
    const off = 100 - Math.round(value * 100);
    let dot = "";
    if (marker != null && marker > 0) {
      const a = marker * 2 * Math.PI;
      dot = `<circle class="marker" cx="${(50 + 42 * Math.cos(a)).toFixed(2)}" cy="${(50 + 42 * Math.sin(a)).toFixed(2)}" r="4.5"/>`;
    }
    return `
      <div class="ring ${cls}" role="img" aria-label="${esc(aria)}">
        <div class="ring-box">
          <svg viewBox="0 0 100 100" aria-hidden="true"><circle class="track" cx="50" cy="50" r="42" stroke-width="9" fill="none"/>
            <circle class="fill" cx="50" cy="50" r="42" stroke-width="9" fill="none" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${off}" stroke-linecap="round"/>${dot}</svg>
          <span class="val">${pct(value)}</span>
        </div>
        <b>${esc(label)}</b><small>${esc(sub)}</small>
      </div>`;
  }

  function chart(cy) {
    const W = 320, H = 150, P = 6, dim = cy.days;
    const x = d => P + (d - 1) / (dim - 1) * (W - 2 * P);
    const y = v => H - P - v * (H - 2 * P);
    const s = C.cycleSeries(cy, state.snaps);
    const line = pts => pts.map(([d, v]) => `${x(d).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
    // The pace line reaches 1/30 at the end of day 1 and 100% at the end of day 30.
    const paceLine = `<line x1="${x(1)}" y1="${y(1 / dim)}" x2="${x(dim)}" y2="${y(1)}" class="c-pace"/>`;
    const grid = [0, .5, 1].map(v => `<line x1="0" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="c-grid"/>`).join("");
    const body = s.any
      ? `<polyline points="${line(s.res)}" class="c-res"/><polyline points="${line(s.exec)}" class="c-exec"/>`
      : `<text x="${W / 2}" y="${H / 2}" class="c-empty" text-anchor="middle">${esc(t("app.nothing"))}</text>`;
    const ticks = [1, 10, 20, dim].map(d => `<span style="inset-inline-start:${((d - 1) / (dim - 1) * 100).toFixed(1)}%">${KH.num(d)}</span>`).join("");
    return `
      <div class="legend">
        <span><i class="lg lg-pace"></i>${esc(t("app.legPace"))}</span>
        <span><i class="lg lg-exec"></i>${esc(t("app.legExec"))}</span>
        <span><i class="lg lg-res"></i>${esc(t("app.legRes"))}</span>
      </div>
      <svg viewBox="0 0 ${W} ${H}" class="chart" aria-hidden="true">${grid}${paceLine}${body}</svg>
      <div class="ticks" aria-hidden="true">${ticks}</div>`;
  }

  function goalBadge(g, paceVal) {
    if (g.kind !== "action") return "";
    const p = C.goalPct(g);
    if (p >= 1) return `<small class="gb gb-done">${esc(t("app.done"))}</small>`;
    const diff = p - paceVal;
    if (diff <= -0.03) return `<small class="gb gb-behind">${esc(t("app.behindBy", { n: pct(-diff) }))}</small>`;
    if (diff >= 0.05) return `<small class="gb gb-ahead">${esc(t("app.aheadBy", { n: pct(diff) }))}</small>`;
    return "";
  }

  /* ---------- Render ---------- */
  function render() {
    KH.apply();
    const cy = C.cycle(state.startAt, state.n);
    const nav = `
      <div class="month-nav">
        <button type="button" class="icon-btn" id="prevM" aria-label="${esc(t("app.prev"))}" ${state.n <= 1 ? "disabled" : ""}><span class="arrow">‹</span></button>
        <div class="cycle-title">
          <h1>${esc(t("app.cycle", { n: KH.num(state.n) }))}</h1>
          <small>${esc(rangeLabel(cy))}</small>
        </div>
        <button type="button" class="icon-btn" id="nextM" aria-label="${esc(t("app.next"))}" ${state.n >= state.current ? "disabled" : ""}><span class="arrow">›</span></button>
      </div>`;
    const moved = new Set(Object.entries(state.snaps).filter(([, s]) => s.moved).map(([d]) => d));
    const streakN = C.streak(moved);
    const streakHtml = `<p class="streak-line"><span class="flame" aria-hidden="true">🔥</span> ${esc(t("app.streak", { n: KH.num(streakN) }))}</p>`;
    const localBar = store.mode === "local"
      ? `<div class="local-bar"><span>💾 ${esc(t("app.localBar"))}</span>${cloudReady ? `<a href="auth.html?mode=signup">${esc(t("app.localCta"))}</a>` : ""}</div>` : "";

    const m = state.month;
    if (!m) {
      const isCurrent = cy.state === "current";
      root.innerHTML = `${nav}${streakHtml}${localBar}
        <section class="card empty">
          <div class="empty-ico" aria-hidden="true">🗓️</div>
          <h2>${esc(t("app.emptyT", { d: KH.num(cy.day), n: KH.num(cy.days) }))}</h2>
          <p>${esc(isCurrent ? t("app.emptyD") : t("app.emptyOther"))}</p>
          ${isCurrent ? `<a class="btn btn-primary" href="start.html">${esc(t("app.emptyCta"))}</a>` : ""}
        </section>`;
      bindNav(); return;
    }

    const paceVal = cy.pace;
    const sc = C.scores(m.goals);
    const st = C.status(sc.exec, paceVal);
    const isCurrent = cy.state === "current";
    let paceText;
    if (isCurrent) paceText = t("app.day", { d: KH.num(cy.day), m: KH.num(cy.days), p: pct(sc.exec), s: pct(paceVal) });
    else if (cy.state === "past") paceText = t("app.past", { n: KH.num(state.n), p: pct(sc.exec) });
    else paceText = t("app.future");

    const rings = `
      <section class="rings" aria-label="Scores">
        ${ring("ring-exec", sc.exec, t("ring.exec"), `${KH.num(sc.actionsHit)} / ${KH.num(sc.counts.actions)}`, paceVal,
          t("app.ringExec", { p: pct(sc.exec), s: pct(paceVal), h: KH.num(sc.actionsHit), n: KH.num(sc.counts.actions) }))}
        ${ring("ring-money", sc.money, t("ring.money"), sc.moneyTarget ? t("app.of", { t: KH.num(sc.moneyTarget) + " " + curLabel(m.currency) }) : "—", sc.moneyTarget ? paceVal : null,
          t("app.ringMoney", { v: KH.num(sc.moneyValue), t: KH.num(sc.moneyTarget) }))}
        ${ring("ring-res", sc.res, t("ring.res"), t("ring.resSub", { n: KH.num(sc.counts.results) }), null,
          t("app.ringRes", { p: pct(sc.res), n: KH.num(sc.counts.results) }))}
      </section>`;

    const paceCard = `
      <section class="card pace-card">
        <p class="pace-text">${esc(paceText)}</p>
        <div class="pace-meta">
          ${isCurrent ? `<span class="pill ${st === "behind" ? "pill-warn" : st === "ahead" ? "pill-ahead" : "pill-good"}">${esc(t("st." + st))}</span>` : ""}
          ${isCurrent ? `<small>${esc(t("app.left", { n: KH.num(cy.days - cy.day) }))}</small>` : ""}
        </div>
        ${chart(cy)}
      </section>`;

    if (openInit) { m.categories.forEach(c => openCats.add(c.id)); openInit = false; }

    const cats = m.categories.map(c => {
      const goals = m.goals.filter(g => g.categoryId === c.id);
      const actions = goals.filter(g => g.kind === "action");
      const scored = actions.length > 0;
      const cp = scored ? actions.reduce((s, g) => s + C.goalPct(g), 0) / actions.length
        : goals.reduce((s, g) => s + C.goalPct(g), 0) / Math.max(1, goals.length);
      const cst = scored ? t("st." + C.status(cp, paceVal)) : t("app.tracked");
      const open = openCats.has(c.id);
      return `
        <section class="card cat ${open ? "open" : ""}" data-cat="${esc(c.id)}">
          <button type="button" class="cat-head" aria-expanded="${open}" aria-controls="cat-${esc(c.id)}">
            <span class="cat-name"><span aria-hidden="true">${esc(c.icon || "")}</span> ${esc(c.name)}</span>
            <span class="cat-pct">${pct(cp)}<small>${esc(cst)}</small></span>
            <span class="chev" aria-hidden="true">▾</span>
          </button>
          <div class="cat-bar" aria-hidden="true"><i style="width:${Math.round(cp * 100)}%"></i><b style="inset-inline-start:${Math.round(paceVal * 100)}%"></b></div>
          <ul class="goal-list" id="cat-${esc(c.id)}" ${open ? "" : "hidden"}>
            ${goals.map(g => `
              <li class="goal-row kind-${g.kind}" data-goal="${esc(g.id)}">
                <div class="goal-top">
                  <span class="goal-name">${esc(g.name)} ${goalBadge(g, paceVal)}</span>
                  <button type="button" class="goal-val" data-log="${esc(g.id)}" aria-label="${esc(g.name)}: ${esc(fmtVal(g.value, g))} / ${esc(fmtVal(g.target, g))}">
                    <span class="v">${KH.num(g.value)}</span> / ${esc(fmtVal(g.target, g))}
                  </button>
                </div>
                <input type="range" class="slider" min="0" max="${g.target}" step="${g.target >= 500 ? Math.round(g.target / 100) : 1}" value="${Math.min(g.value, g.target)}"
                  aria-label="${esc(g.name)}" style="--p:${Math.round(C.goalPct(g) * 100)}%">
                ${g.note ? `<p class="goal-note">📝 ${esc(g.note)}</p>` : ""}
              </li>`).join("")}
          </ul>
        </section>`;
    }).join("");

    root.innerHTML = `${nav}${streakHtml}${localBar}${rings}${paceCard}<div class="cats">${cats}</div>
      <p class="score-note">${esc(t("app.scoreNote"))}</p>`;
    bindNav(); bindCats();
  }

  /* ---------- Events ---------- */
  function bindNav() {
    root.querySelector("#prevM").addEventListener("click", () => { if (state.n > 1) { state.n--; load(); } });
    root.querySelector("#nextM").addEventListener("click", () => { if (state.n < state.current) { state.n++; load(); } });
  }

  function bindCats() {
    root.querySelectorAll(".cat-head").forEach(btn => btn.addEventListener("click", () => {
      const sec = btn.closest(".cat"), id = sec.dataset.cat;
      const open = !openCats.has(id);
      open ? openCats.add(id) : openCats.delete(id);
      localStorage.setItem("kh_open", JSON.stringify([...openCats]));
      sec.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", String(open));
      sec.querySelector(".goal-list").hidden = !open;
    }));
    root.querySelectorAll(".slider").forEach(sl => {
      const li = sl.closest(".goal-row");
      sl.addEventListener("input", () => {
        li.querySelector(".v").textContent = KH.num(Number(sl.value));
        sl.style.setProperty("--p", (sl.value / sl.max * 100) + "%");
      });
      sl.addEventListener("change", () => setValue(li.dataset.goal, Number(sl.value)));
    });
    root.querySelectorAll("[data-log]").forEach(b => b.addEventListener("click", () => openLog(b.dataset.log)));
  }

  async function setValue(goalId, value, note) {
    const g = state.month.goals.find(x => x.id === goalId);
    if (!g) return;
    const patch = { value: Math.max(0, value) };
    if (note !== undefined) patch.note = note;
    const before = { value: g.value, note: g.note };
    const changed = patch.value !== g.value;
    Object.assign(g, patch);
    render();
    try {
      await store.updateGoal(state.n, goalId, patch);
      if (state.n === state.current) {
        const sc = C.scores(state.month.goals);
        const key = C.dateKey(new Date());
        const prev = state.snaps[key];
        const snap = { exec: sc.exec, res: sc.res, moved: (prev && prev.moved) || changed };
        state.snaps[key] = snap;
        await store.putSnapshot(key, snap);
        render();
      }
    } catch (e) {
      console.error(e); Object.assign(g, before); render(); toast(t("app.saveErr"));
    }
  }

  /* ---------- Log dialog ---------- */
  const dlg = document.getElementById("logDialog");
  const form = document.getElementById("logForm");
  let logging = null;
  function openLog(goalId) {
    const g = state.month.goals.find(x => x.id === goalId);
    logging = g;
    document.getElementById("logTitle").textContent = g.name;
    document.getElementById("logValue").value = g.value;
    document.getElementById("logUnit").textContent = "/ " + fmtVal(g.target, g);
    document.getElementById("logNote").value = g.note || "";
    KH.apply(dlg);
    dlg.showModal();
    const inp = document.getElementById("logValue"); inp.focus(); inp.select();
  }
  document.getElementById("logCancel").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
  form.addEventListener("submit", e => {
    e.preventDefault();
    if (!logging) return;
    const v = Number(document.getElementById("logValue").value);
    if (!Number.isFinite(v) || v < 0) return;
    setValue(logging.id, v, document.getElementById("logNote").value.trim());
    dlg.close();
  });

  /* ---------- Account ---------- */
  function setupAccount() {
    const btn = document.getElementById("account");
    if (store.mode !== "cloud" || !state.user) return;
    const name = (state.user.user_metadata && state.user.user_metadata.full_name) || state.user.email || "?";
    btn.textContent = name.trim().charAt(0).toUpperCase();
    btn.title = t("app.logout");
    btn.setAttribute("aria-label", t("app.logout"));
    btn.hidden = false;
    btn.addEventListener("click", async () => {
      if (!confirm(t("app.logout") + "?")) return;
      await store.signOut(); location.href = "index.html";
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
