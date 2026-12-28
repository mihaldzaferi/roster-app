// Creates the demo logins and fills the demo workspace with the example data. Run once after
// the migrations, and again any time to put the demo back:
//
//   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SECRET_KEY=<secret key> DEMO_PASSWORD=<password> node scripts/setup-demo.mjs
//
// The secret key gets past every access rule. Pass it on the command line; never commit it.
// DEMO_PASSWORD is the same as EXPO_PUBLIC_DEMO_PASSWORD in .env.

// Same as DEMO in src/lib/auth.tsx, and the writers' emails in src/lib/data.ts.
const MANAGER = 'manager@example.com';
const WRITERS = ['brage', 'emma', 'jonas', 'sara', 'adrian', 'nora'].map((n) => `${n}@example.com`);

const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key, DEMO_PASSWORD: password } = process.env;
if (!url || !key || !password) {
  console.error('Set SUPABASE_URL, SUPABASE_SECRET_KEY and DEMO_PASSWORD.');
  process.exit(1);
}

// Plain HTTP calls, so this runs on any Node version (the JS client wants WebSockets).
const call = async (path, body) => {
  const res = await fetch(`${url}${path}`, {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  return { ok: res.ok, status: res.status, text };
};

for (const email of [MANAGER, ...WRITERS]) {
  const r = await call('/auth/v1/admin/users', { email, password, email_confirm: true });
  const exists = !r.ok && /already|registered|exists/i.test(r.text);
  if (!r.ok && !exists) throw new Error(`${email}: ${r.status} ${r.text}`);
  console.log(exists ? `exists   ${email}` : `created  ${email}`);
}

const r = await call('/rest/v1/rpc/setup_demo', { manager_email: MANAGER });
if (!r.ok) throw new Error(`setup_demo: ${r.status} ${r.text}`);
console.log(`Demo workspace ready: ${JSON.parse(r.text)}`);
