/* WhistleLogic accounts: Google sign-in and progress sync (Cloudflare Worker + D1).

   Sign-in: the app makes a random secret, keeps it, and sends only its hash to
   /auth/start. Google sends the person back to /auth/callback, which hands the
   app a one-time code. /auth/exchange trades that code for a session, and only
   works for the browser holding the original secret. Nothing about a new
   person is saved as an account until they send the sign-up form.

   Bindings: DB (D1), SITE_URL, ALLOWED_ORIGINS, GOOGLE_CLIENT_ID (vars),
   GOOGLE_CLIENT_SECRET (secret; set in the Cloudflare dashboard, never here). */
const enc = new TextEncoder();
const MIN = 60e3, DAY = 864e5;
const FLOW_TTL = 15 * MIN, HANDOFF_TTL = 30 * MIN, SESSION_TTL = 180 * DAY;
const MAX_DATA = 300 * 1024;
const YEARS = ["0", "1-2", "3-5", "6-10", "11+"];
const STATES = "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY Other".split(" ");

const b64u = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = () => b64u(crypto.getRandomValues(new Uint8Array(32)));
const sha = async s => b64u(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
class HttpError extends Error { constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; } }

function cors(request, env) {
  const origin = request.headers.get("Origin"), h = { Vary: "Origin" };
  if (origin && env.ALLOWED_ORIGINS.split(",").map(s => s.trim()).includes(origin)) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    h["Access-Control-Allow-Headers"] = "Authorization, Content-Type";
    h["Access-Control-Max-Age"] = "86400";
  }
  return h;
}
const json = (data, status, headers) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers } });
const redirect = url => new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });

async function readBody(request) {
  const text = await request.text();
  if (text.length > MAX_DATA + 2048) throw new HttpError(413, "too large");
  let v; try { v = JSON.parse(text || "{}"); } catch { throw new HttpError(400, "bad json"); }
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new HttpError(400, "bad json");
  return v;
}
function cleanProfile(p) {
  if (!p || typeof p !== "object") return null;
  const clean = (v, n) => String(v || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);
  const first = clean(p.first, 40);
  if (!first || !YEARS.includes(p.years) || !STATES.includes(p.state)) return null;
  return { first, years: p.years, state: p.state, assoc: clean(p.assoc, 80), weekly: p.weekly === true ? 1 : 0 };
}
const publicUser = u => ({ email: u.email, first: u.first_name, years: u.years, state: u.state, assoc: u.assoc, weekly: !!u.weekly });

async function authStart(url, env, now) {
  const challenge = url.searchParams.get("c") || "";
  if (!TOKEN.test(challenge)) throw new HttpError(400, "bad request");
  const state = random(), verifier = random(), nonce = random();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM flows WHERE created_at < ?").bind(now - FLOW_TTL),
    env.DB.prepare("DELETE FROM handoffs WHERE created_at < ?").bind(now - HANDOFF_TTL),
    env.DB.prepare("INSERT INTO flows (state, challenge, verifier, nonce, created_at) VALUES (?,?,?,?,?)").bind(await sha(state), challenge, verifier, nonce, now)
  ]);
  return redirect("https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID, redirect_uri: url.origin + "/auth/callback", response_type: "code", scope: "openid email",
    state, nonce, code_challenge: await sha(verifier), code_challenge_method: "S256", prompt: "select_account"
  }));
}
async function authCallback(url, env, now) {
  const back = r => redirect(env.SITE_URL + "/join.html#signin=" + r);
  const state = url.searchParams.get("state") || "", code = url.searchParams.get("code") || "";
  if (!TOKEN.test(state)) return back("failed");
  const flow = await env.DB.prepare("DELETE FROM flows WHERE state = ? RETURNING *").bind(await sha(state)).first();
  if (url.searchParams.get("error")) return back("cancelled");
  if (!flow || now - flow.created_at > FLOW_TTL || !code) return back("expired");
  let claims;
  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: url.origin + "/auth/callback", grant_type: "authorization_code", code_verifier: flow.verifier })
    });
    if (!res.ok) { console.log("google token status", res.status); return back("failed"); }
    /* The ID token comes straight from Google over TLS, so its claims are checked here without a separate signature check (OpenID Connect Core 3.1.3.7). */
    const part = (await res.json()).id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), c => c.charCodeAt(0))));
  } catch (e) { console.log("google token error"); return back("failed"); }
  const issOk = claims.iss === "https://accounts.google.com" || claims.iss === "accounts.google.com";
  if (!issOk || claims.aud !== env.GOOGLE_CLIENT_ID || claims.nonce !== flow.nonce || !(claims.exp * 1000 > now) || !claims.sub || claims.email_verified !== true || !claims.email) return back("failed");
  const once = random();
  await env.DB.prepare("INSERT INTO handoffs (hash, challenge, sub, email, created_at) VALUES (?,?,?,?,?)").bind(await sha(once), flow.challenge, String(claims.sub), String(claims.email).slice(0, 254), now).run();
  return back("code." + once);
}
async function authExchange(body, env, now) {
  if (!TOKEN.test(body.code) || !TOKEN.test(body.secret)) throw new HttpError(400, "bad request");
  const hash = await sha(body.code);
  const h = await env.DB.prepare("SELECT * FROM handoffs WHERE hash = ?").bind(hash).first();
  if (!h || now - h.created_at > HANDOFF_TTL || h.challenge !== await sha(body.secret)) throw new HttpError(401, "expired");
  let user = await env.DB.prepare("SELECT * FROM users WHERE sub = ?").bind(h.sub).first();
  const isNew = !user;
  if (isNew) {
    const p = cleanProfile(body.profile);
    if (!p || body.agree !== true) return { needProfile: true, email: h.email };
  }
  /* one use only: whoever deletes the row wins */
  if (!await env.DB.prepare("DELETE FROM handoffs WHERE hash = ? RETURNING hash").bind(hash).first()) throw new HttpError(401, "expired");
  if (isNew) {
    const p = cleanProfile(body.profile);
    await env.DB.prepare("INSERT INTO users (id, sub, email, first_name, years, state, assoc, weekly, created_at, last_seen) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(sub) DO NOTHING")
      .bind(crypto.randomUUID(), h.sub, h.email, p.first, p.years, p.state, p.assoc, p.weekly, now, now).run();
    user = await env.DB.prepare("SELECT * FROM users WHERE sub = ?").bind(h.sub).first();
  } else {
    await env.DB.prepare("UPDATE users SET email = ?, last_seen = ? WHERE id = ?").bind(h.email, now, user.id).run();
    user.email = h.email;
  }
  const token = random();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE last_seen < ?").bind(now - SESSION_TTL),
    env.DB.prepare("INSERT INTO sessions (hash, user_id, created_at, last_seen) VALUES (?,?,?,?)").bind(await sha(token), user.id, now, now)
  ]);
  return { token, user: publicUser(user), created: isNew };
}
async function auth(request, env, now) {
  const m = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get("Authorization") || "");
  const hash = m && await sha(m[1]);
  const row = hash && await env.DB.prepare("SELECT u.*, s.last_seen AS session_seen FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ?").bind(hash).first();
  if (!row || now - row.session_seen > SESSION_TTL) throw new HttpError(401, "signed out");
  if (now - row.session_seen > DAY) await env.DB.batch([
    env.DB.prepare("UPDATE sessions SET last_seen = ? WHERE hash = ?").bind(now, hash),
    env.DB.prepare("UPDATE users SET last_seen = ? WHERE id = ?").bind(now, row.id)
  ]);
  return { user: row, hash };
}
/* {rev, data?}: with data, saves it if rev is still current, otherwise 409 with the newer copy to merge. Without data, returns the saved copy if it is newer. */
async function sync(body, me, env, now) {
  const rev = Number.isInteger(body.rev) && body.rev >= 0 ? body.rev : 0, id = me.user.id;
  const current = () => env.DB.prepare("SELECT rev, data FROM progress WHERE user_id = ?").bind(id).first();
  if (body.data !== undefined) {
    if (!body.data || typeof body.data !== "object" || Array.isArray(body.data)) throw new HttpError(400, "bad data");
    const text = JSON.stringify(body.data);
    if (text.length > MAX_DATA) throw new HttpError(413, "too large");
    const saved = rev === 0
      ? await env.DB.prepare("INSERT INTO progress (user_id, rev, data, updated_at) VALUES (?,1,?,?) ON CONFLICT(user_id) DO NOTHING RETURNING rev").bind(id, text, now).first()
      : await env.DB.prepare("UPDATE progress SET rev = rev + 1, data = ?, updated_at = ? WHERE user_id = ? AND rev = ? RETURNING rev").bind(text, now, id, rev).first();
    if (saved) return { rev: saved.rev, user: publicUser(me.user) };
    const cur = await current();
    throw new HttpError(409, "conflict", cur ? { rev: cur.rev, data: JSON.parse(cur.data) } : { rev: 0, data: null });
  }
  const cur = await current();
  return { rev: cur ? cur.rev : 0, data: cur && cur.rev !== rev ? JSON.parse(cur.data) : null, user: publicUser(me.user) };
}
async function update(body, me, env) {
  const u = me.user;
  const p = cleanProfile({ first: body.first ?? u.first_name, years: body.years ?? u.years, state: body.state ?? u.state, assoc: body.assoc ?? u.assoc, weekly: body.weekly ?? !!u.weekly });
  if (!p) throw new HttpError(400, "bad profile");
  await env.DB.prepare("UPDATE users SET first_name=?, years=?, state=?, assoc=?, weekly=? WHERE id=?").bind(p.first, p.years, p.state, p.assoc, p.weekly, u.id).run();
  return { user: { email: u.email, first: p.first, years: p.years, state: p.state, assoc: p.assoc, weekly: !!p.weekly } };
}
async function remove(me, env) {
  await env.DB.batch(["DELETE FROM progress WHERE user_id = ?", "DELETE FROM sessions WHERE user_id = ?", "DELETE FROM users WHERE id = ?"].map(s => env.DB.prepare(s).bind(me.user.id)));
  return { ok: true };
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url), now = Date.now(), h = cors(request, env), route = request.method + " " + url.pathname;
    try {
      if (route === "GET /health") return json({ ok: true, ready: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) }, 200, h);
      if (route === "GET /auth/start") return await authStart(url, env, now);
      if (route === "GET /auth/callback") return await authCallback(url, env, now);
      if (!h["Access-Control-Allow-Origin"]) return json({ error: "origin" }, 403, h);
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
      if (request.method !== "POST") return json({ error: "not found" }, 404, h);
      if (url.pathname === "/auth/exchange") return json(await authExchange(await readBody(request), env, now), 200, h);
      if (!["/sync", "/update", "/signout", "/delete"].includes(url.pathname)) return json({ error: "not found" }, 404, h);
      const me = await auth(request, env, now);
      if (url.pathname === "/signout") { await env.DB.prepare("DELETE FROM sessions WHERE hash = ?").bind(me.hash).run(); return json({ ok: true }, 200, h); }
      if (url.pathname === "/delete") return json(await remove(me, env), 200, h);
      const body = await readBody(request);
      return json(url.pathname === "/sync" ? await sync(body, me, env, now) : await update(body, me, env), 200, h);
    } catch (e) {
      if (!(e instanceof HttpError)) console.log("error", e && e.message);
      return json({ error: e instanceof HttpError ? e.message : "server error", ...(e.extra || {}) }, e.status || 500, h);
    }
  }
};
