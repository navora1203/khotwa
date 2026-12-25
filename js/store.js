/* Khotwa — data store. Everything a person has is one document ("doc", see calc.js).
   - LocalStore: the doc in localStorage (no account).
   - CloudStore: the doc in Supabase table kh_docs (one row per user, Row Level Security),
     used when js/config.js is filled in. It also keeps a copy on the device, so a change made
     without a connection, or just before closing the page, is sent the next time it can be.
     Two devices: changes are merged day by day (KHCalc.merge), not overwritten. */
window.KHStore = (function () {
  const cfg = window.KH_CONFIG || {};
  const cloudReady = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  // Accounts are set up but their library did not load: never fall back to an empty local doc.
  const broken = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && !window.supabase);
  const clone = o => JSON.parse(JSON.stringify(o));
  const blank = () => ({ v: 2, start: null, why: "", currency: "MAD", goals: [], logs: {}, days: {} });
  const fix = d => Object.assign(blank(), d || {});
  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.error(e); } };

  const LocalStore = {
    mode: "local",
    async init() { if (broken) throw new Error("accounts library not loaded"); return { mode: "local", user: null }; },
    async load() { return fix(read("kh_doc")); },
    stash(doc) { localStorage.setItem("kh_doc", JSON.stringify(doc)); },
    async save(doc) { this.stash(doc); return doc; },
    async signOut() {}
  };

  const sb = cloudReady ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
  let key = null;                       // where this user's device copy lives
  let base = blank(), stamp = null;     // the last version seen on the server

  async function fetchRow() {
    const { data, error } = await sb.from("kh_docs").select("doc,updated_at").maybeSingle();
    if (error) throw error;
    return { doc: fix(data && data.doc), stamp: data ? data.updated_at : null };
  }

  const CloudStore = {
    mode: "cloud",
    async init() {
      const { data } = await sb.auth.getSession();
      const user = data.session ? data.session.user : null;
      key = user ? "kh_copy:" + user.id : null;
      return { mode: "cloud", user };
    },
    async load() {
      const copy = read(key);
      let row;
      try { row = await fetchRow(); }
      catch (e) {
        if (!copy) throw e;
        base = fix(copy.base); stamp = copy.stamp;
        return fix(copy.doc);
      }
      if (copy && copy.dirty) {
        const mine = KHCalc.merge(fix(copy.base), fix(copy.doc), row.doc);
        base = row.doc; stamp = row.stamp;
        try { return await this.save(mine); } catch (e) { console.error(e); return mine; }
      }
      base = clone(row.doc); stamp = row.stamp;
      write(key, { base, stamp, doc: base, dirty: false });
      return row.doc;
    },
    /* Keep a change on the device at once, before it is sent. */
    stash(doc) { write(key, { base, stamp, doc, dirty: true }); },
    get dirty() { const c = read(key); return !!(c && c.dirty); },
    /* Sends the doc and returns what is now saved (with the other device's changes, if any). */
    async save(doc) {
      let out = clone(doc);
      this.stash(out);
      const row = await fetchRow();
      if (row.stamp !== stamp) {
        // base stays as it was until the save succeeds: a retry must merge from the same point.
        out = KHCalc.merge(base, out, row.doc);
      }
      const { data, error } = await sb.from("kh_docs")
        .upsert({ doc: out, updated_at: new Date().toISOString() }, { onConflict: "user_id" }).select("updated_at").single();
      if (error) throw error;
      base = clone(out); stamp = data.updated_at;
      const now = read(key);            // tapped again while sending? then it stays "not sent yet"
      const same = now && JSON.stringify(now.doc) === JSON.stringify(doc);
      write(key, { base, stamp, doc: same || !now ? out : KHCalc.merge(clone(doc), now.doc, out), dirty: !!now && !same });
      return out;
    },
    async signOut() { await sb.auth.signOut({ scope: "local" }); localStorage.removeItem(key); }
  };

  return { store: cloudReady ? CloudStore : LocalStore, cloudReady, client: sb, blank };
})();
