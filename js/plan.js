/* Khotwa — write your goals. No ready-made goals: every goal is typed by the person. */
(async function () {
  const { store } = KHStore;
  const C = KHCalc;
  const view = document.getElementById("view");
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : "g" + Date.now() + Math.random().toString(16).slice(2));
  const MAX = 5;

  const CAD = { daily: "كل نهار", weekly: "كل سيمانة", monthly: "فالشهر" };
  const KIND = { action: "فعل فيدي", result: "نتيجة", money: "مدخول" };
  let session;
  try { session = await store.init(); } catch (e) { console.error(e); view.innerHTML = `<p class="err">ما قدرتش نجيب الأهداف ديالك. شوف الكونيكسيون وعاود.</p>`; return; }
  if (store.mode === "cloud" && !session.user) { location.replace("auth.html?mode=login"); return; }
  let doc;
  try { doc = await store.load(); } catch (e) { console.error(e); view.innerHTML = `<p class="err">ما قدرتش نجيب الأهداف ديالك. شوف الكونيكسيون وعاود.</p>`; return; }

  const editing = doc.goals.length > 0;
  document.getElementById("back").hidden = !editing;
  let rows = doc.goals.map(g => ({ ...g }));
  if (!rows.length) rows.push(blankRow());
  let why = doc.why || "";
  // Leaving with unsaved writing: let the browser ask first.
  let touched = false;
  view.addEventListener("input", () => { touched = true; });
  window.addEventListener("beforeunload", e => { if (touched) e.preventDefault(); });

  function blankRow() {
    return { id: uid(), name: "", kind: "action", cadence: "weekly", target: "", min: "", unit: "", focus: false, plan: "", created: null };
  }

  function render() {
    const focusId = (rows.find(r => r.focus && r.kind === "action") || {}).id;
    view.innerHTML = `
      <h1 tabindex="-1">${editing ? "بدّل الأهداف ديالك" : "كتب الأهداف ديالك"}</h1>
      <p class="sub">${editing ? "التبديلات كتبدا من دابا. داكشي لي سجلتي كيبقى." : "الشهر ديالك كيبدا النهار لي كتسجل فيه هاد الأهداف، وكيسالي فنفس التاريخ فالشهر الجاي."}</p>

      <label class="why">
        <b>علاش كتدير هادشي؟</b>
        <small>جملة بكلامك نتا. غادي تبان ليك كل نهار.</small>
        <textarea id="why" rows="2" maxlength="200" placeholder="كتب السبب ديالك…">${esc(why)}</textarea>
      </label>

      <div class="rows">${rows.map((r, i) => rowHtml(r, i, focusId)).join("")}</div>

      ${rows.length < MAX ? `
        <button type="button" class="btn btn-ghost add" id="add">+ زيد هدف</button>` : `<p class="cap">وصلتي لـ ${MAX} أهداف، هادا هو الحد.</p>`}

      <p class="err" id="err" hidden></p>
      <div class="ob-foot">
        <button type="button" class="btn btn-primary grow" id="save">${editing ? "سجّل التبديلات" : "سجّل وبدا الشهر ديالي"}</button>
      </div>`;
    bind();
  }

  function rowHtml(r, i, focusId) {
    const money = r.kind === "money";
    return `
      <fieldset class="row" data-i="${i}">
        <legend class="sr">الهدف ${i + 1}</legend>
        <div class="row-top">
          <input class="name" data-f="name" value="${esc(r.name)}" maxlength="60" placeholder="شنو الهدف؟" aria-label="سمية الهدف">
          <button type="button" class="x" data-del="${i}" aria-label="حيّد هاد الهدف">×</button>
        </div>
        <div class="seg" role="group" aria-label="النوع">
          ${Object.entries(KIND).map(([k, l]) => `<button type="button" data-kind="${k}" aria-pressed="${r.kind === k}">${l}</button>`).join("")}
        </div>
        <div class="seg" role="group" aria-label="الإيقاع">
          ${Object.entries(CAD).map(([k, l]) => `<button type="button" data-cad="${k}" aria-pressed="${r.cadence === k}" ${money && k !== "monthly" ? "disabled" : ""}>${l}</button>`).join("")}
        </div>
        ${money ? `<small class="hint">المدخول كيبقى شهري، ومعاه نقطة تفتيش كل سيمانة.</small>` : ""}
        <div class="nums">
          <label>الهدف <input type="number" inputmode="decimal" min="1" step="any" data-f="target" value="${esc(r.target)}"></label>
          <label>الوحدة <input data-f="unit" maxlength="16" value="${esc(r.unit)}" placeholder="${money ? "درهم" : "باش كتحسب؟"}"></label>
          ${r.kind === "action" && r.cadence === "daily" ? `<label>الحد الأدنى <input type="number" inputmode="decimal" min="0" step="any" data-f="min" value="${esc(r.min || "")}" placeholder="اختياري"></label>` : ""}
        </div>
        ${r.kind === "action" ? `${r.cadence === "daily" ? `<small class="hint">الحد الأدنى: شحال كتدير فالنهار الصعيب باش ما تحبسش.</small>` : ""}
        <label class="focus"><input type="radio" name="focus" data-focus="${i}" ${focusId === r.id ? "checked" : ""}> هادا هو الهدف لي غادي نركز عليه هاد السيمانة</label>
        ${focusId === r.id ? `<label class="planl">متى بالضبط؟ <span>من بعد</span>
          <input data-f="plan" maxlength="60" value="${esc(r.plan)}" placeholder="حاجة كتديرها كل نهار"></label>
          <small class="hint">ربطو بحاجة كديرها ديجا كل نهار.</small>` : ""}` : ""}
      </fieldset>`;
  }

  function bind() {
    view.querySelector("#why").addEventListener("input", e => { why = e.target.value; });
    view.querySelectorAll(".row").forEach(fs => {
      const r = rows[Number(fs.dataset.i)];
      fs.querySelectorAll("[data-f]").forEach(inp => inp.addEventListener("input", () => { r[inp.dataset.f] = inp.value; }));
      fs.querySelectorAll("[data-kind]").forEach(b => b.addEventListener("click", () => {
        const was = r.kind; r.kind = b.dataset.kind;
        if (r.kind === "money") { r.cadence = "monthly"; if (!r.unit) r.unit = "درهم"; }
        else if (was === "money" && r.unit === "درهم") r.unit = "";
        if (r.kind !== "action") { r.focus = false; r.min = ""; }
        render();
      }));
      fs.querySelectorAll("[data-cad]").forEach(b => b.addEventListener("click", () => { r.cadence = b.dataset.cad; render(); }));
      const f = fs.querySelector("[data-focus]");
      if (f) f.addEventListener("change", () => { rows.forEach(x => { x.focus = x === r; }); render(); });
    });
    view.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => {
      const r = rows[Number(b.dataset.del)];
      if (Object.values(doc.logs).some(l => l[r.id]) && !confirm(`تحيّد "${r.name}"؟ ما غاديش يبقى يبان فالتتبع، حتى فالشهور لي فاتو.`)) return;
      touched = true;
      rows.splice(Number(b.dataset.del), 1); if (!rows.length) rows.push(blankRow()); render();
    }));
    const add = view.querySelector("#add");
    if (add) add.addEventListener("click", () => { rows.push(blankRow()); render(); view.querySelector(".row:last-child .name").focus(); });
    view.querySelector("#save").addEventListener("click", save);
  }

  async function save() {
    const err = view.querySelector("#err");
    const goals = rows.filter(r => r.name.trim() || r.target);
    const bad = goals.find(r => !r.name.trim() || !(Number(r.target) > 0));
    if (!goals.length || bad) { err.textContent = "كل هدف خاصو سمية ورقم أكبر من 0."; err.hidden = false; return; }
    const today = C.todayKey();
    const clean = goals.map(r => ({
      id: r.id, name: r.name.trim(), kind: r.kind, cadence: r.kind === "money" ? "monthly" : r.cadence,
      target: Number(r.target), min: r.kind === "action" && r.cadence === "daily" && Number(r.min) > 0 ? Math.min(Number(r.min), Number(r.target)) : 0,
      unit: (r.unit || "").trim(), focus: r.kind === "action" && !!r.focus, plan: r.focus ? (r.plan || "").trim() : "",
      created: r.created || today }));
    const btn = view.querySelector("#save"); btn.disabled = true;
    try {
      doc = await store.load();          // the newest copy: days logged on another device stay
      doc.goals = clean; doc.why = why.trim();
      // The first month starts the day goals are written. Nothing recorded yet? Then it moves to today.
      if (!doc.start || !C.hasRecords(doc)) doc.start = today;
      await store.save(doc); touched = false; location.href = "app.html";
    }
    catch (e) { console.error(e); btn.disabled = false; err.textContent = "ما تسجلش. شوف الكونيكسيون وعاود."; err.hidden = false; }
  }

  render();
})();
