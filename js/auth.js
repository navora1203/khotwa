/* Khotwa — log in / forgotten password / new password (Supabase Auth).
   No sign-up here: this is a personal app and the account already exists. */
(async function () {
  const { cloudReady, client: sb } = KHStore;
  const view = document.getElementById("view");
  const asked = new URLSearchParams(location.search).get("mode");
  let mode = asked === "reset" || asked === "newpass" ? asked : "login";
  let email = "";

  if (!cloudReady) {
    const cfg = window.KH_CONFIG || {};
    view.innerHTML = cfg.supabaseUrl
      ? `<p class="msg msg-err" role="alert">ما قدرتش نحل صفحة الدخول. شوف الكونيكسيون وعاود.</p>`
      : `<p class="sub">الحساب ما مخدمش. الأهداف محفوظين غير فهاد الجهاز.</p><a class="btn btn-primary" href="app.html">كمل</a>`;
    return;
  }
  function pwField(label, auto) {
    return `<label for="password">${label}</label>
      <div class="pw">
        <input id="password" type="password" required minlength="8" autocomplete="${auto}">
        <button type="button" class="pw-toggle" id="pwToggle" aria-label="بيّن كلمة السر" aria-pressed="false">👁</button>
      </div>`;
  }
  const mailField = `<label for="email">الإيميل</label>
      <input id="email" type="email" autocomplete="email" required dir="ltr">`;

  function render(err) {
    const V = {
      login: `<h1>دخل للحساب</h1><p class="sub">غير نتا لي كتشوف الأهداف ديالك.</p>
        <form id="form" class="auth-form">${mailField}${pwField("كلمة السر", "current-password")}
          <a href="#" class="forgot" id="go">نسيتي كلمة السر؟</a>
          <p id="msg" class="msg" role="alert" hidden></p>
          <button class="btn btn-primary" type="submit">دخل</button></form>`,
      reset: `<h1>نسيتي كلمة السر؟</h1><p class="sub">غادي نصيفطو ليك رابط فالإيميل باش تدير وحدة جديدة.</p>
        <form id="form" class="auth-form">${mailField}
          <p id="msg" class="msg" role="alert" hidden></p>
          <button class="btn btn-primary" type="submit">صيفط ليا الرابط</button></form>
        <p class="have"><a href="#" id="go">رجع للدخول</a></p>`,
      newpass: `<h1>كلمة سر جديدة</h1><p class="sub">8 ديال الحروف ولا كثر.</p>
        <form id="form" class="auth-form">${pwField("كلمة السر الجديدة", "new-password")}
          <p id="msg" class="msg" role="alert" hidden></p>
          <button class="btn btn-primary" type="submit">سجّل كلمة السر الجديدة</button></form>`
    };
    view.innerHTML = V[mode];
    const mail = view.querySelector("#email"); if (mail) mail.value = email;
    if (err) say("err", err);
    const go = view.querySelector("#go");
    if (go) go.addEventListener("click", e => {
      e.preventDefault(); email = mail.value;
      mode = mode === "login" ? "reset" : "login";
      history.replaceState(null, "", "?mode=" + mode); render();
    });
    const eye = view.querySelector("#pwToggle");
    if (eye) eye.addEventListener("click", () => {
      const inp = view.querySelector("#password"), show = inp.type === "password";
      inp.type = show ? "text" : "password"; eye.setAttribute("aria-pressed", String(show));
    });
    view.querySelector("#form").addEventListener("submit", submit);
  }

  function say(type, text) {
    const m = view.querySelector("#msg"); m.className = "msg msg-" + type; m.textContent = text; m.hidden = false;
  }
  function why(error) {
    console.error(error);
    const s = String(error.message || "").toLowerCase();
    if (s.includes("invalid login")) return "الإيميل ولا كلمة السر ماشي صحيحين.";
    if (error.status === 429) return "جربتي بزاف. تسنى شوية وعاود.";
    if (s.includes("different from the old")) return "هادي هي كلمة السر القديمة. دير وحدة أخرى.";
    if (s.includes("fetch") || s.includes("network")) return "ما كاينش الكونيكسيون. عاود من بعد.";
    return "وقع شي مشكل. عاود.";
  }

  async function submit(e) {
    e.preventDefault();
    const btn = view.querySelector("button[type=submit]"); btn.disabled = true;
    const mail = view.querySelector("#email"), pw = view.querySelector("#password");
    let error = null;
    try {
      if (mode === "login") ({ error } = await sb.auth.signInWithPassword({ email: mail.value.trim(), password: pw.value }));
      else if (mode === "newpass") ({ error } = await sb.auth.updateUser({ password: pw.value }));
      else ({ error } = await sb.auth.resetPasswordForEmail(mail.value.trim(), { redirectTo: new URL("auth.html?mode=newpass", location.href).href }));
    } catch (x) { error = x; }
    btn.disabled = false;
    if (error) { say("err", why(error)); return; }
    if (mode === "reset") { say("ok", "إلا كان عندك حساب بهاد الإيميل، راه الرابط فالطريق. شوف حتى السبام."); return; }
    location.replace("app.html");
  }

  const { data } = await sb.auth.getSession();
  if (mode === "newpass") { if (!data.session) { mode = "reset"; render("هاد الرابط سالا الوقت ديالو. طلب واحد جديد."); return; } }
  else if (data.session) { location.replace("app.html"); return; }
  render();
})();
