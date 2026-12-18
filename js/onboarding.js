/* Khotwa — 3-step onboarding. The draft is kept in localStorage ("kh_draft"). */
(function () {
  const DRAFT_KEY = "kh_draft";
  const view = document.getElementById("view");
  const stepLabel = document.getElementById("stepLabel");
  const bars = document.querySelectorAll(".progress i");
  const t = KH.t;

  const now = new Date();
  const monthKey = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");

  let state = load() || {
    step: 1,
    areas: [],
    goals: [],          // {id, area, name:{..}|string, target, unit, kind, on}
    currency: KH.lang === "en" ? "USD" : "MAD",
    month: monthKey,
    startDay: now.getDate(),
    saved: false
  };

  function load() {
    // The draft no longer expires at the end of a calendar month: goals belong to a 30-day cycle.
    try { return JSON.parse(localStorage.getItem(DRAFT_KEY)) || null; }
    catch { return null; }
  }
  function save() { localStorage.setItem(DRAFT_KEY, JSON.stringify(state)); }

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const L = obj => typeof obj === "string" ? obj : (obj[KH.lang] || obj.en);
  const areaById = id => KH_AREAS.find(a => a.id === id);
  const curLabel = () => L(KH_CURRENCIES.find(c => c.code === state.currency).label);
  const unitOf = g => g.unit === "$cur" ? curLabel() : g.unit;
  const stepSize = n => n >= 5000 ? 500 : n >= 1000 ? 100 : n >= 200 ? 10 : n >= 60 ? 5 : 1;

  /* Build the goal list from the chosen areas, keeping earlier edits. */
  function syncGoals() {
    const areas = state.areas.length ? state.areas : KH_AREAS.map(a => a.id);
    const kept = new Map(state.goals.map(g => [g.id, g]));
    const next = [];
    areas.forEach(areaId => {
      (KH_GOALS[areaId] || []).forEach((g, i) => {
        next.push(kept.get(g.id) || { id: g.id, area: areaId, name: g.name, target: g.target, unit: g.unit, kind: g.kind,
          on: state.areas.length ? i < 2 : false });
      });
    });
    state.goals.filter(g => g.custom).forEach(g => next.push(g));
    state.goals = next;
  }

  /* ---------- Step 1: areas ---------- */
  function step1() {
    view.innerHTML = `
      <h1>${esc(t("ob.s1.title"))}</h1>
      <p class="sub">${esc(t("ob.s1.sub"))}</p>
      <div class="areas" role="group" aria-label="${esc(t("ob.s1.title"))}">
        ${KH_AREAS.map(a => `
          <button type="button" class="area" data-id="${a.id}" aria-pressed="${state.areas.includes(a.id)}">
            <span class="area-ico" aria-hidden="true">${a.icon}</span>
            <span>${esc(L(a.name))}</span>
            <span class="tick" aria-hidden="true">✓</span>
          </button>`).join("")}
      </div>
      <div class="ob-foot">
        <button type="button" class="btn btn-ghost" id="skip">${esc(t("ob.skip"))}</button>
        <button type="button" class="btn btn-primary grow" id="next" ${state.areas.length ? "" : "disabled"}>${esc(t("ob.continue"))}</button>
      </div>
      <p class="have">${esc(t("ob.have"))} <a href="auth.html?mode=login">${esc(t("nav.login"))}</a></p>`;

    view.querySelectorAll(".area").forEach(btn => btn.addEventListener("click", () => {
      const id = btn.dataset.id;
      state.areas = state.areas.includes(id) ? state.areas.filter(x => x !== id) : [...state.areas, id];
      btn.setAttribute("aria-pressed", String(state.areas.includes(id)));
      view.querySelector("#next").disabled = !state.areas.length;
      save();
    }));
    view.querySelector("#next").addEventListener("click", () => go(2));
    view.querySelector("#skip").addEventListener("click", () => { state.areas = []; go(2); });
  }

  /* ---------- Step 2: goals ---------- */
  function goalRow(g) {
    const kindKey = g.kind === "action" ? "kind.action" : g.kind === "money" ? "kind.money" : "kind.result";
    return `
      <li class="goal ${g.on ? "on" : ""}" data-id="${esc(g.id)}">
        <label class="goal-main">
          <input type="checkbox" ${g.on ? "checked" : ""}>
          <span class="check" aria-hidden="true">✓</span>
          <span class="goal-text">
            <b>${esc(L(g.name))}</b>
            <small class="kind kind-${g.kind}">${esc(t(kindKey))}</small>
          </span>
        </label>
        <div class="stepper" ${g.on ? "" : "hidden"}>
          <button type="button" class="minus" aria-label="−">−</button>
          <input type="number" inputmode="numeric" min="1" value="${g.target}" aria-label="${esc(L(g.name))}">
          <button type="button" class="plus" aria-label="+">+</button>
          <span class="unit">${esc(unitOf(g))}</span>
        </div>
      </li>`;
  }

  function step2() {
    syncGoals();
    const month = KH.monthName();
    const groups = [...new Set(state.goals.map(g => g.area))];
    const hasMoney = state.goals.some(g => g.unit === "$cur");

    view.innerHTML = `
      <h1>${esc(t("ob.s2.title", { month }))}</h1>
      <p class="sub">${esc(t("ob.s2.sub"))}</p>
      ${hasMoney ? `
        <label class="currency">${esc(t("currency"))}
          <select id="cur">${KH_CURRENCIES.map(c => `<option value="${c.code}" ${c.code === state.currency ? "selected" : ""}>${c.code} · ${esc(L(c.label))}</option>`).join("")}</select>
        </label>` : ""}
      <div class="groups">
        ${groups.map(areaId => {
          const a = areaById(areaId);
          const title = a ? `${a.icon} ${L(a.name)}` : "✨ " + t("ob.custom");
          return `<section class="group"><h2>${esc(title)}</h2><ul class="goals">${state.goals.filter(g => g.area === areaId).map(goalRow).join("")}</ul></section>`;
        }).join("")}
      </div>
      <details class="add-goal">
        <summary>+ ${esc(t("ob.add"))}</summary>
        <form id="addForm" class="add-form">
          <input name="name" required maxlength="60" placeholder="${esc(t("ob.addPh"))}">
          <input name="target" type="number" min="1" required value="10" aria-label="${esc(t("ob.addTarget"))}">
          <button class="btn btn-dark btn-sm">${esc(t("ob.addBtn"))}</button>
        </form>
      </details>
      <div class="ob-foot sticky">
        <button type="button" class="btn btn-ghost" id="back">${esc(t("ob.back"))}</button>
        <button type="button" class="btn btn-primary grow" id="next"></button>
      </div>`;

    const next = view.querySelector("#next");
    const refreshCount = () => {
      const n = state.goals.filter(g => g.on).length;
      next.disabled = n === 0;
      next.textContent = n ? `${t("ob.see")} · ${t("ob.picked", { n: KH.num(n) })}` : t("ob.none");
    };
    refreshCount();

    view.querySelectorAll(".goal").forEach(li => {
      const g = state.goals.find(x => x.id === li.dataset.id);
      const box = li.querySelector("input[type=checkbox]");
      const stepper = li.querySelector(".stepper");
      const num = li.querySelector("input[type=number]");
      box.addEventListener("change", () => {
        g.on = box.checked; li.classList.toggle("on", g.on); stepper.hidden = !g.on; save(); refreshCount();
      });
      const setVal = v => { g.target = Math.max(1, Math.round(v) || 1); num.value = g.target; save(); };
      li.querySelector(".minus").addEventListener("click", () => setVal(g.target - stepSize(g.target - 1)));
      li.querySelector(".plus").addEventListener("click", () => setVal(g.target + stepSize(g.target)));
      num.addEventListener("change", () => setVal(Number(num.value)));
    });

    const cur = view.querySelector("#cur");
    if (cur) cur.addEventListener("change", () => {
      state.currency = cur.value; save();
      view.querySelectorAll(".goal").forEach(li => {
        const g = state.goals.find(x => x.id === li.dataset.id);
        li.querySelector(".unit").textContent = unitOf(g);
      });
    });

    view.querySelector("#addForm").addEventListener("submit", e => {
      e.preventDefault();
      const f = new FormData(e.target);
      const name = String(f.get("name")).trim();
      if (!name) return;
      state.goals.push({ id: "c" + Date.now(), area: "custom", custom: true, name, target: Math.max(1, Number(f.get("target")) || 1), unit: "", kind: "action", on: true });
      save(); render();
    });

    view.querySelector("#back").addEventListener("click", () => go(1));
    next.addEventListener("click", () => go(3));
  }

  /* ---------- Step 3: preview ---------- */
  function ring(cls, label, sub) {
    return `
      <div class="ring ${cls}">
        <div class="ring-box">
          <svg viewBox="0 0 100 100"><circle class="track" cx="50" cy="50" r="42" stroke-width="10" fill="none"/><circle class="fill" cx="50" cy="50" r="42" stroke-width="10" fill="none" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100" stroke-linecap="round"/></svg>
          <span class="val">${KH.num(0)}%</span>
        </div>
        <b>${esc(label)}</b><small>${esc(sub)}</small>
      </div>`;
  }

  function step3() {
    const picked = state.goals.filter(g => g.on);
    const actions = picked.filter(g => g.kind === "action");
    const results = picked.filter(g => g.kind === "result");
    const money = picked.filter(g => g.kind === "money");
    const moneyTarget = money.reduce((s, g) => s + g.target, 0);
    const month = KH.monthName();
    const groups = [...new Set(picked.map(g => g.area))];

    view.innerHTML = state.saved ? savedView() : `
      <h1>${esc(t("ob.s3.title", { month }))}</h1>
      <p class="sub">${esc(t("ob.s3.sub", { a: KH.num(actions.length), r: KH.num(results.length + money.length) }))}</p>
      <div class="rings">
        ${ring("ring-exec", t("ring.exec"), t("ring.execSub", { n: KH.num(actions.length) }))}
        ${ring("ring-money", t("ring.money"), moneyTarget ? t("ring.moneySub", { v: KH.num(moneyTarget) + " " + curLabel() }) : "—")}
        ${ring("ring-res", t("ring.res"), t("ring.resSub", { n: KH.num(results.length) }))}
      </div>
      <div class="preview">
        ${groups.map(areaId => {
          const a = areaById(areaId);
          return `<section class="pv-group"><h2>${esc(a ? `${a.icon} ${L(a.name)}` : "✨ " + t("ob.custom"))}</h2>
            ${picked.filter(g => g.area === areaId).map(g => `
              <div class="pv-row"><span>${esc(L(g.name))}</span><b>${KH.num(0)} / ${KH.num(g.target)} ${esc(unitOf(g))}</b></div>`).join("")}
          </section>`;
        }).join("")}
      </div>
      <div class="ob-foot">
        <button type="button" class="btn btn-ghost" id="back">${esc(t("ob.back"))}</button>
        <button type="button" class="btn btn-primary grow" id="save">${esc(t("ob.save"))}</button>
      </div>
      <p class="have">${esc(t("ob.note"))}</p>`;

    if (state.saved) {
      view.querySelector("#edit").addEventListener("click", () => { state.saved = false; go(2); });
      return;
    }
    view.querySelector("#back").addEventListener("click", () => go(2));
    // The dashboard picks the saved draft up (after sign-up when accounts are on).
    view.querySelector("#save").addEventListener("click", () => { state.saved = true; save(); location.href = "app.html"; });
  }

  function savedView() {
    return `
      <div class="saved">
        <div class="saved-ico" aria-hidden="true">✓</div>
        <h1>${esc(t("ob.savedT"))}</h1>
        <p class="sub">${esc(t("ob.savedD"))}</p>
        <div class="ob-foot col">
          <button type="button" class="btn btn-ghost" id="edit">${esc(t("ob.edit"))}</button>
          <a class="btn btn-dark" href="index.html">${esc(t("ob.home"))}</a>
        </div>
      </div>`;
  }

  /* ---------- Router ---------- */
  function go(n) { state.step = n; save(); render(); window.scrollTo({ top: 0, behavior: "smooth" }); }
  function render() {
    KH.apply();
    stepLabel.textContent = t("ob.step", { n: KH.num(state.step) });
    bars.forEach((b, i) => b.classList.toggle("done", i < state.step));
    if (state.step === 1) step1();
    else if (state.step === 2) step2();
    else step3();
    const h = view.querySelector("h1");
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }

  KH.bindSwitch();
  document.addEventListener("kh:lang", render);
  render();
})();
