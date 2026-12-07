/* ============================================================
   DRELVOX — account backend config (public values only).

   The account backend is a Supabase project (ref
   mbrureyzghbyjjdtrmph). Its Project URL and anon key live here:

     window.DRELVO_AUTH = {
       url: "https://mbrureyzghbyjjdtrmph.supabase.co",
       anonKey: "<anon public key>"
     };

   Both values are PUBLIC client values by design — the anon key
   is safe to ship in a web page; row-level security in the
   backend is what protects account data. Never put a service
   key or any secret in this file.

   The account page (account.html + account.js) reads this config
   and talks ONLY to this project URL: Google sign-in, email
   sign-up / sign-in, password recovery, and the signed-in
   customer's entitlements all go through it.
   ============================================================ */
window.DRELVO_AUTH = {
  url: "https://mbrureyzghbyjjdtrmph.supabase.co",
  anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1icnVyZXl6Z2hieWpqZHRybXBoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwMjMzMTAsImV4cCI6MjExMTU5OTMxMH0.QBWV6-iywFHboi1d5asBikOV7fkAxni_vpEX3OCXWuw"
};
