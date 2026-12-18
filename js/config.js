/* Khotwa — connection settings.
   Leave these empty and Khotwa saves everything on this device only.
   Fill them from Supabase (Project Settings → API) to turn on real accounts:
   the "Project URL" and the "anon public" key. The anon key is safe to ship in a web page;
   the database rules in supabase/schema.sql keep every user's data private.
   NEVER put the "service_role" key here. */
window.KH_CONFIG = {
  supabaseUrl: "https://gadnyxutwsccntsfdptn.supabase.co",
  supabaseAnonKey: "sb_publishable_Z2pQ4n4latdt5j4zkBD_cg_5w45khwq"
};
