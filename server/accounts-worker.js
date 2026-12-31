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
const publicUser = u => ({ email: u.email, first: u.first_name, years: u.years, state: u.state, assoc: u.assoc, weekly: !!u.weekly, ...(u.admin ? { admin: true, waiting: u.waiting || 0 } : {}) });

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
  const row = hash && await env.DB.prepare("SELECT u.*, s.last_seen AS session_seen, a.user_id AS admin FROM sessions s JOIN users u ON u.id = s.user_id LEFT JOIN admins a ON a.user_id = u.id WHERE s.hash = ?").bind(hash).first();
  if (!row || now - row.session_seen > SESSION_TTL) throw new HttpError(401, "signed out");
  if (now - row.session_seen > DAY) await env.DB.batch([
    env.DB.prepare("UPDATE sessions SET last_seen = ? WHERE hash = ?").bind(now, hash),
    env.DB.prepare("UPDATE users SET last_seen = ? WHERE id = ?").bind(now, row.id)
  ]);
  if (row.admin) row.waiting = (await env.DB.prepare("SELECT COUNT(*) AS n FROM crews WHERE live = 0").first()).n;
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
  return { user: publicUser({ ...u, first_name: p.first, years: p.years, state: p.state, assoc: p.assoc, weekly: p.weekly }) };
}
async function remove(me, env) {
  await env.DB.batch(["DELETE FROM crew_pics WHERE id IN (SELECT id FROM crews WHERE user_id = ?)", "DELETE FROM crews WHERE user_id = ?", "DELETE FROM admins WHERE user_id = ?", "DELETE FROM progress WHERE user_id = ?", "DELETE FROM sessions WHERE user_id = ?", "DELETE FROM users WHERE id = ?"].map(s => env.DB.prepare(s).bind(me.user.id)));
  return { ok: true };
}
/* Crew photo wall. Photos are JPEGs kept as base64 text in crew_pics. Nothing is public until an admin approves it; "don't post" and "remove" erase it. */
const MAX_PIC = 400 * 1024, CREW_PAGE = 24, CREW_CAP = 800; /* keeps the database under the free 500 MB */
const tidy = (v, n) => typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n) : "";
const crewOut = c => ({ id: c.id, refs: JSON.parse(c.refs), city: c.city, state: c.state, assoc: c.assoc, live: !!c.live, crop: c.crop ? JSON.parse(c.crop) : null, at: c.posted_at || c.sent_at });
/* How the photo sits in its frame: [left-right 0-1, up-down 0-1, zoom]. Empty means the app's default. */
const cropText = c => Array.isArray(c) && c.length === 3 && c.every(Number.isFinite) && c[0] >= 0 && c[0] <= 1 && c[1] >= 0 && c[1] <= 1 && c[2] >= 0.1 && c[2] <= 5 ? JSON.stringify(c.map(n => Math.round(n * 1000) / 1000)) : "";
const crewErase = (env, id) => env.DB.batch(["DELETE FROM crew_pics WHERE id = ?", "DELETE FROM crews WHERE id = ?"].map(s => env.DB.prepare(s).bind(id)));
async function crewJpeg(env, id) {
  const p = await env.DB.prepare("SELECT jpeg FROM crew_pics WHERE id = ?").bind(id).first();
  return p && Uint8Array.from(atob(p.jpeg), c => c.charCodeAt(0));
}
async function crewPhoto(id, env) {
  const c = await env.DB.prepare("SELECT live FROM crews WHERE id = ?").bind(id).first();
  const pic = c && c.live && await crewJpeg(env, id);
  if (!pic) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(pic, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff" } });
}
async function crewList(body, env) {
  const before = Number.isInteger(body.before) && body.before > 0 ? body.before : Number.MAX_SAFE_INTEGER;
  const rows = (await env.DB.prepare("SELECT * FROM crews WHERE live = 1 AND posted_at < ? ORDER BY posted_at DESC LIMIT ?").bind(before, CREW_PAGE + 1).all()).results;
  return { crews: rows.slice(0, CREW_PAGE).map(crewOut), more: rows.length > CREW_PAGE };
}
async function crewSend(request, me, env, now) {
  if (!(Number(request.headers.get("Content-Length")) <= MAX_PIC + 8192)) throw new HttpError(413, "too large");
  let d, photo;
  try { const f = await request.formData(); d = JSON.parse(f.get("info")); photo = new Uint8Array(await f.get("photo").arrayBuffer()); } catch { throw new HttpError(400, "bad form"); }
  const refs = d && Array.isArray(d.refs) ? d.refs.map(r => Array.isArray(r) ? [tidy(r[0], 60), r[1]] : ["", 0]) : [];
  const city = tidy(d && d.city, 60), assoc = tidy(d && d.assoc, 80);
  if (!refs.length || refs.length > 6 || refs.some(r => !r[0] || !Number.isInteger(r[1]) || r[1] < 0 || r[1] > 70) || !city || !assoc || !STATES.includes(d.state) || d.agree !== true) throw new HttpError(400, "bad form");
  if (photo.length > MAX_PIC) throw new HttpError(413, "too large");
  if (photo[0] !== 255 || photo[1] !== 216 || photo[2] !== 255) throw new HttpError(400, "not a photo");
  const n = await env.DB.prepare("SELECT (SELECT COUNT(*) FROM crews WHERE user_id = ? AND live = 0) AS mine, (SELECT COUNT(*) FROM crews) AS total").bind(me.user.id).first();
  if (n.mine >= 3) throw new HttpError(429, "waiting");
  if (n.total >= CREW_CAP) throw new HttpError(507, "full");
  let bin = ""; for (let i = 0; i < photo.length; i += 8192) bin += String.fromCharCode.apply(null, photo.subarray(i, i + 8192));
  const id = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO crew_pics (id, jpeg) VALUES (?,?)").bind(id, btoa(bin)),
    env.DB.prepare("INSERT INTO crews (id, user_id, refs, city, state, assoc, sent_at, crop) VALUES (?,?,?,?,?,?,?,?)").bind(id, me.user.id, JSON.stringify(refs), city, d.state, assoc, now, cropText(d.crop))
  ]);
  return { ok: true };
}
async function crewAction(path, body, me, env, now) {
  const admin = !!me.user.admin;
  if (path === "/crews/mine") return { crews: (await env.DB.prepare("SELECT * FROM crews WHERE user_id = ? ORDER BY sent_at DESC LIMIT 50").bind(me.user.id).all()).results.map(crewOut) };
  if (path === "/crews/queue") {
    if (!admin) throw new HttpError(403, "not allowed");
    return { crews: (await env.DB.prepare("SELECT c.*, u.email FROM crews c JOIN users u ON u.id = c.user_id WHERE c.live = 0 ORDER BY c.sent_at LIMIT 50").all()).results.map(c => ({ ...crewOut(c), from: c.email })) };
  }
  const c = await env.DB.prepare("SELECT * FROM crews WHERE id = ?").bind(String(body.id || "")).first();
  if (!c || !(admin || c.user_id === me.user.id)) throw new HttpError(404, "not found");
  if (path === "/crews/photo") { const pic = await crewJpeg(env, c.id); if (!pic) throw new HttpError(404, "not found"); return pic; }
  if (path === "/crews/crop") {
    const crop = cropText(body.crop);
    if (!crop) throw new HttpError(400, "bad crop");
    await env.DB.prepare("UPDATE crews SET crop = ? WHERE id = ?").bind(crop, c.id).run();
    return { ok: true };
  }
  if (path === "/crews/approve") {
    if (!admin) throw new HttpError(403, "not allowed");
    await env.DB.prepare("UPDATE crews SET live = 1, posted_at = ? WHERE id = ? AND live = 0").bind(now, c.id).run();
  } else await crewErase(env, c.id);
  return { ok: true };
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url), now = Date.now(), h = cors(request, env), route = request.method + " " + url.pathname;
    try {
      if (route === "GET /health") return json({ ok: true, ready: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) }, 200, h);
      if (route === "GET /auth/start") return await authStart(url, env, now);
      if (route === "GET /auth/callback") return await authCallback(url, env, now);
      const pic = /^\/crew\/([0-9a-f-]{36})\.jpg$/.exec(url.pathname);
      if (pic && request.method === "GET") return await crewPhoto(pic[1], env);
      if (!h["Access-Control-Allow-Origin"]) return json({ error: "origin" }, 403, h);
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
      if (request.method !== "POST") return json({ error: "not found" }, 404, h);
      if (url.pathname === "/auth/exchange") return json(await authExchange(await readBody(request), env, now), 200, h);
      if (url.pathname === "/crews") return json(await crewList(await readBody(request), env), 200, h);
      if (!["/sync", "/update", "/signout", "/delete", "/crews/send", "/crews/mine", "/crews/queue", "/crews/photo", "/crews/approve", "/crews/crop", "/crews/remove"].includes(url.pathname)) return json({ error: "not found" }, 404, h);
      const me = await auth(request, env, now);
      if (url.pathname === "/signout") { await env.DB.prepare("DELETE FROM sessions WHERE hash = ?").bind(me.hash).run(); return json({ ok: true }, 200, h); }
      if (url.pathname === "/delete") return json(await remove(me, env), 200, h);
      if (url.pathname === "/crews/send") return json(await crewSend(request, me, env, now), 200, h);
      const body = await readBody(request);
      if (url.pathname.startsWith("/crews/")) {
        const out = await crewAction(url.pathname, body, me, env, now);
        return out instanceof Uint8Array ? new Response(out, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store", ...h } }) : json(out, 200, h);
      }
      return json(url.pathname === "/sync" ? await sync(body, me, env, now) : await update(body, me, env), 200, h);
    } catch (e) {
      if (!(e instanceof HttpError)) console.log("error", e && e.message);
      return json({ error: e instanceof HttpError ? e.message : "server error", ...(e.extra || {}) }, e.status || 500, h);
    }
  }
};
