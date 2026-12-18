/* Khotwa — data store. Same async API for two back ends:
   - LocalStore: everything in localStorage (no account; works offline)
   - CloudStore: Supabase (auth + Postgres), used when js/config.js is filled in.

   Goals are grouped in 30-day cycles. Cycle n is saved in the "ym" column as a code:
   cycle 1 = "0000-01", cycle 2 = "0000-02", … (cycleCode). Real calendar months
   ("2026-12") saved by older versions are moved into cycle 1 the first time it loads.

   Cycle shape used by the app:
   { key, startDay, currency,
     categories: [{ id, name, icon, sort }],
     goals: [{ id, categoryId, name, target, unit, kind, value, note, sort }] } */
window.KHStore = (function () {
  const cfg = window.KH_CONFIG || {};
  const cloudReady = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : "id" + Date.now() + Math.random().toString(16).slice(2));
  const L = obj => typeof obj === "string" ? obj : (obj[KH.lang] || obj.en);

  const cycleCode = n => String(Math.floor(n / 100)).padStart(4, "0") + "-" + String(n % 100).padStart(2, "0");
  const isCalendarMonth = ym => /^\d{4}-\d{2}$/.test(ym) && Number(ym.slice(0, 4)) >= 1000;

  /* Turn the onboarding draft into a cycle object. */
  function cycleFromDraft(draft, key) {
    const picked = draft.goals.filter(g => g.on);
    const areaIds = [...new Set(picked.map(g => g.area))];
    const categories = areaIds.map((areaId, i) => {
      const a = (window.KH_AREAS || []).find(x => x.id === areaId);
      return { id: uid(), area: areaId, name: a ? L(a.name) : KH.t("ob.custom"), icon: a ? a.icon : "✨", sort: i };
    });
    const goals = picked.map((g, i) => ({
      id: uid(), categoryId: categories.find(c => c.area === g.area).id,
      name: L(g.name), target: g.target, unit: g.unit, kind: g.kind, value: 0, note: "", sort: i
    }));
    return { key, startDay: 1, currency: draft.currency || "MAD", categories: categories.map(({ area, ...c }) => c), goals };
  }

  /* ---------------- Local ---------------- */
  const LocalStore = {
    mode: "local",
    _key: "kh_data",
    _read() { try { return JSON.parse(localStorage.getItem(this._key)) || { months: {}, snapshots: {} }; } catch { return { months: {}, snapshots: {} }; } },
    _write(d) { localStorage.setItem(this._key, JSON.stringify(d)); },
    async init() {
      // No account here: the first cycle starts the first time Khotwa is used on this device.
      let startAt = localStorage.getItem("kh_start");
      if (!startAt) { startAt = new Date().toISOString(); localStorage.setItem("kh_start", startAt); }
      return { mode: "local", user: null, startAt };
    },
    async loadCycle(n) {
      const d = this._read(), key = cycleCode(n);
      if (!d.months[key] && n === 1) {
        const legacy = Object.keys(d.months).find(isCalendarMonth);
        if (legacy) { d.months[key] = { ...d.months[legacy], key, startDay: 1 }; delete d.months[legacy]; this._write(d); }
      }
      return d.months[key] || null;
    },
    async updateGoal(n, goalId, patch) {
      const d = this._read(); const m = d.months[cycleCode(n)]; if (!m) return;
      const g = m.goals.find(x => x.id === goalId); if (!g) return;
      Object.assign(g, patch); this._write(d);
    },
    async putSnapshot(day, snap) { const d = this._read(); d.snapshots[day] = snap; this._write(d); },
    async snapshots() { return this._read().snapshots; },
    async importDraft(draft, n) {
      const d = this._read(), key = cycleCode(n);
      if (!d.months[key]) { d.months[key] = cycleFromDraft(draft, key); this._write(d); }
      return d.months[key];
    },
    async signOut() {}
  };

  /* ---------------- Cloud (Supabase) ---------------- */
  const sb = cloudReady ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
  const COLS = "id, ym, start_day, currency, categories(id, name, icon, sort), goals(id, category_id, name, target, unit, kind, value, note, sort)";
  const CloudStore = {
    mode: "cloud",
    client: sb,
    async init() {
      const { data } = await sb.auth.getSession();
      const user = data.session ? data.session.user : null;
      // The first cycle starts the moment the account was created.
      return { mode: "cloud", user, startAt: user ? user.created_at : null };
    },
    async loadCycle(n) {
      const key = cycleCode(n);
      let { data, error } = await sb.from("months").select(COLS).eq("ym", key).maybeSingle();
      if (error) throw error;
      if (!data && n === 1) {
        // Older versions saved calendar months: move the first one into cycle 1.
        const { data: old, error: e2 } = await sb.from("months").select("id, ym").order("created_at").limit(5);
        if (e2) throw e2;
        const legacy = (old || []).find(r => isCalendarMonth(r.ym));
        if (legacy) {
          const { error: e3 } = await sb.from("months").update({ ym: key, start_day: 1 }).eq("id", legacy.id);
          if (e3) throw e3;
          ({ data, error } = await sb.from("months").select(COLS).eq("ym", key).maybeSingle());
          if (error) throw error;
        }
      }
      if (!data) return null;
      return {
        id: data.id, key, startDay: 1, currency: data.currency,
        categories: data.categories.sort((a, b) => a.sort - b.sort),
        goals: data.goals.sort((a, b) => a.sort - b.sort).map(g => ({
          id: g.id, categoryId: g.category_id, name: g.name, target: Number(g.target), unit: g.unit,
          kind: g.kind, value: Number(g.value), note: g.note || "", sort: g.sort }))
      };
    },
    async updateGoal(n, goalId, patch) {
      const { error } = await sb.from("goals").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", goalId);
      if (error) throw error;
    },
    async putSnapshot(day, snap) {
      const { error } = await sb.from("snapshots").upsert({ day, exec: snap.exec, res: snap.res, moved: snap.moved }, { onConflict: "user_id,day" });
      if (error) throw error;
    },
    async snapshots() {
      const { data, error } = await sb.from("snapshots").select("day, exec, res, moved").order("day", { ascending: false }).limit(1000);
      if (error) throw error;
      const out = {}; data.forEach(s => { out[s.day] = { exec: s.exec, res: s.res, moved: s.moved }; });
      return out;
    },
    async importDraft(draft, n) {
      const existing = await this.loadCycle(n);
      if (existing) return existing;
      const m = cycleFromDraft(draft, cycleCode(n));
      const { data: month, error: e1 } = await sb.from("months")
        .insert({ ym: m.key, start_day: 1, currency: m.currency }).select("id").single();
      if (e1) throw e1;
      const { error: e2 } = await sb.from("categories")
        .insert(m.categories.map(c => ({ id: c.id, month_id: month.id, name: c.name, icon: c.icon, sort: c.sort })));
      if (e2) throw e2;
      const { error: e3 } = await sb.from("goals").insert(m.goals.map(g => ({
        id: g.id, month_id: month.id, category_id: g.categoryId, name: g.name, target: g.target,
        unit: g.unit, kind: g.kind, value: 0, note: "", sort: g.sort })));
      if (e3) throw e3;
      return this.loadCycle(n);
    },
    async signOut() { await sb.auth.signOut(); }
  };

  return { store: cloudReady ? CloudStore : LocalStore, cloudReady, client: sb, cycleCode };
})();
