/* Khotwa — sign up / log in / reset password (Supabase Auth). */
(async function () {
  const { cloudReady, client: sb } = KHStore;
  const view = document.getElementById("view");
  const t = KH.t;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const params = new URLSearchParams(location.search);
  let mode = ["signup", "login", "reset"].includes(params.get("mode")) ? params.get("mode") : "signup";
  let message = null; // { type: "ok" | "err", text }

  KH.bindSwitch();
  document.addEventListener("kh:lang", render);

  // Already signed in? Go straight to the dashboard.
  if (cloudReady) {
    const { data } = await sb.auth.getSession();
    if (data.session) { location.replace("app.html"); return; }
    sb.auth.onAuthStateChange((event, session) => { if (session && event === "SIGNED_IN") location.replace("app.html"); });
  }

  function render() {
    KH.apply();
    if (!cloudReady) {
      view.innerHTML = `
        <div class="saved">
          <div class="saved-ico" aria-hidden="true">💾</div>
          <h1>${esc(t("auth.offT"))}</h1>
          <p class="sub">${esc(t("auth.offD"))}</p>
          <div class="ob-foot col"><a class="btn btn-primary" href="app.html">${esc(t("auth.offCta"))}</a></div>
        </div>`;
      return;
    }

    const msg = message ? `<p class="msg msg-${message.type}" role="${message.type === "err" ? "alert" : "status"}">${esc(message.text)}</p>` : "";

    if (mode === "reset") {
      view.innerHTML = `
        <h1>${esc(t("auth.resetT"))}</h1>
        <p class="sub">${esc(t("auth.resetD"))}</p>
        ${msg}
        <form id="form" class="auth-form" novalidate>
          <label for="email">${esc(t("auth.email"))}</label>
          <input id="email" name="email" type="email" autocomplete="email" required placeholder="you@email.com">
          <button class="btn btn-primary" type="submit">${esc(t("auth.doReset"))}</button>
        </form>
        <p class="have"><a href="#" id="toLogin">${esc(t("auth.backLogin"))}</a></p>`;
      view.querySelector("#toLogin").addEventListener("click", e => { e.preventDefault(); switchTo("login"); });
      view.querySelector("#form").addEventListener("submit", onReset);
      return;
    }

    const signup = mode === "signup";
    view.innerHTML = `
      <div class="tabs" role="tablist">
        <button type="button" role="tab" aria-selected="${signup}" data-mode="signup">${esc(t("auth.signup"))}</button>
        <button type="button" role="tab" aria-selected="${!signup}" data-mode="login">${esc(t("auth.login"))}</button>
      </div>
      <button type="button" class="btn btn-ghost google" id="google">
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
        ${esc(t("auth.google"))}
      </button>
      <p class="or"><span>${esc(t("auth.or"))}</span></p>
      ${msg}
      <form id="form" class="auth-form" novalidate>
        ${signup ? `
          <label for="name">${esc(t("auth.name"))}</label>
          <input id="name" name="name" autocomplete="name" required maxlength="60">` : ""}
        <label for="email">${esc(t("auth.email"))}</label>
        <input id="email" name="email" type="email" autocomplete="email" required placeholder="you@email.com">
        <label for="password">${esc(t("auth.password"))}</label>
        <div class="pw">
          <input id="password" name="password" type="password" required minlength="8" autocomplete="${signup ? "new-password" : "current-password"}">
          <button type="button" class="pw-toggle" id="pwToggle" aria-label="${esc(t("auth.show"))}" aria-pressed="false">👁</button>
        </div>
        ${signup ? `<small class="hint">${esc(t("auth.min"))}</small>` : `<a href="#" class="forgot" id="forgot">${esc(t("auth.forgot"))}</a>`}
        <button class="btn btn-primary" type="submit">${esc(t(signup ? "auth.doSignup" : "auth.doLogin"))}</button>
      </form>
      <p class="have">🔒 ${esc(t("auth.privacy"))}</p>
      <p class="have"><a href="start.html">${esc(t("auth.build"))}</a></p>`;

    view.querySelectorAll("[data-mode]").forEach(b => b.addEventListener("click", () => switchTo(b.dataset.mode)));
    view.querySelector("#google").addEventListener("click", onGoogle);
    view.querySelector("#pwToggle").addEventListener("click", e => {
      const inp = view.querySelector("#password"); const show = inp.type === "password";
      inp.type = show ? "text" : "password"; e.currentTarget.setAttribute("aria-pressed", String(show));
    });
    const forgot = view.querySelector("#forgot");
    if (forgot) forgot.addEventListener("click", e => { e.preventDefault(); switchTo("reset"); });
    view.querySelector("#form").addEventListener("submit", signup ? onSignup : onLogin);
  }

  function switchTo(m) {
    mode = m; message = null;
    history.replaceState(null, "", "?mode=" + m);
    render();
  }
  function busy(on) {
    const b = view.querySelector("button[type=submit]"); if (b) b.disabled = on;
  }
  function fail(err, fallbackKey = "auth.err") {
    console.error(err);
    const msg = String(err && err.message || "").toLowerCase();
    let key = fallbackKey;
    if (msg.includes("invalid login")) key = "auth.errCreds";
    else if (msg.includes("already registered") || msg.includes("already exists")) key = "auth.errExists";
    message = { type: "err", text: t(key) }; render();
  }
  const redirect = () => new URL("app.html", location.href).href;

  async function onSignup(e) {
    e.preventDefault();
    const f = e.target;
    if (!f.reportValidity()) return;
    busy(true);
    const { data, error } = await sb.auth.signUp({
      email: f.email.value.trim(), password: f.password.value,
      options: { data: { full_name: f.name.value.trim() }, emailRedirectTo: redirect() }
    });
    if (error) return fail(error);
    if (data.session) { location.replace("app.html"); return; }
    message = { type: "ok", text: t("auth.checkMail") }; render();
  }

  async function onLogin(e) {
    e.preventDefault();
    const f = e.target;
    if (!f.reportValidity()) return;
    busy(true);
    const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
    if (error) return fail(error);
    location.replace("app.html");
  }

  async function onReset(e) {
    e.preventDefault();
    const f = e.target;
    if (!f.reportValidity()) return;
    busy(true);
    await sb.auth.resetPasswordForEmail(f.email.value.trim(), { redirectTo: redirect() });
    // Same answer whether or not the account exists.
    message = { type: "ok", text: t("auth.resetSent") }; render();
  }

  async function onGoogle() {
    const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: redirect() } });
    if (error) fail(error);
  }

  render();
})();
