/* WhistleLogic accounts: sign-in and progress sync, shared by join.html and
   the app. Everything stays off until account-config.json names a server. */
(function(){
"use strict";
var KEY = "whistleLogicAccount", START = "whistleLogicSignIn";
var cfg = null, app = null, timer = 0, busy = false, again = false, seq = 0, listeners = [];

function read(k){ try{ return JSON.parse(localStorage.getItem(k) || "null"); }catch(e){ return null; } }
function write(k, v){ try{ if(v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; }catch(e){ return false; } }
function acct(){ var a = read(KEY); return a && a.token && a.user ? a : null; }
function tell(msg){ listeners.forEach(function(f){ f(acct(), msg || ""); }); }
function b64u(buf){ return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }

/* Every call is a POST, so the offline cache in sw.js never stores account data. */
function api(path, body, keep){
  var a = acct(), h = {}, form = body instanceof FormData;
  if(!form) h["Content-Type"] = "application/json";
  if(a) h.Authorization = "Bearer " + a.token;
  return fetch(cfg.apiUrl.replace(/\/+$/, "") + path, {method:"POST", headers:h, body:form ? body : JSON.stringify(body || {}), keepalive:!!keep}).then(function(r){
    return r.json().catch(function(){ return {}; }).then(function(d){ d.status = r.status; d.ok2 = r.ok; return d; });
  });
}
var ready = !/^https?:$/.test(location.protocol) ? Promise.resolve(false)
  : fetch("account-config.json", {cache:"no-store"}).then(function(r){ return r.ok ? r.json() : null; }).then(function(c){
      if(!c || typeof c.apiUrl !== "string" || !(/^https:\/\//.test(c.apiUrl) || /^http:\/\/localhost[:/]/.test(c.apiUrl))) return false;
      cfg = c; return true;
    }).catch(function(){ return false; });

/* Google refuses to sign people in inside other apps' built-in browsers. */
function inAppBrowser(){
  var u = navigator.userAgent || "";
  if(/Instagram/i.test(u)) return "Instagram";
  if(/FBAN|FBAV|FB_IAB/i.test(u)) return "Facebook";
  if(/musical_ly|BytedanceWebview|TikTok/i.test(u)) return "TikTok";
  if(/Snapchat/i.test(u)) return "Snapchat";
  if(/Twitter/i.test(u)) return "X";
  if(/LinkedInApp/i.test(u)) return "LinkedIn";
  if(/; wv\)/.test(u)) return "this app";
  return "";
}
function begin(profile){
  if(!cfg || !window.crypto || !crypto.subtle) return Promise.reject(new Error("unavailable"));
  var secret = b64u(crypto.getRandomValues(new Uint8Array(32)));
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret)).then(function(d){
    if(!write(START, {secret:secret, profile:profile || null})) throw new Error("storage");
    location.href = cfg.apiUrl.replace(/\/+$/, "") + "/auth/start?c=" + b64u(d);
  });
}
function finish(code, profile){
  var s = read(START);
  if(!s || !s.secret) return Promise.resolve({error:"expired"});
  var p = profile || s.profile;
  return api("/auth/exchange", {code:code, secret:s.secret, profile:p, agree:!!p}).then(function(d){
    if(d.token){ write(START, null); write(KEY, {token:d.token, user:d.user, rev:0, dirty:true}); }
    return d;
  });
}

/* ---------- combining progress from two devices ----------
   Counts take whichever side has done more, never a sum, so nothing is ever
   counted twice. Lists and badges keep everything from both. */
function obj(o){ return o && typeof o === "object" && !Array.isArray(o) ? o : {}; }
function union(a, b){ var r = (a || []).slice(); (b || []).forEach(function(x){ if(r.indexOf(x) < 0) r.push(x); }); return r; }
function each(a, b, pick){ a = obj(a); b = obj(b); var r = {}; union(Object.keys(a), Object.keys(b)).forEach(function(k){ r[k] = !(k in b) ? a[k] : !(k in a) ? b[k] : pick(a[k], b[k]); }); return r; }
function more(a, b){ a = obj(a); b = obj(b); return (b.attempts || 0) > (a.attempts || 0) ? b : a; }
function stats(a, b){ var r = Object.assign({}, more(a, b)); r.bestStreak = Math.max(obj(a).bestStreak || 0, obj(b).bestStreak || 0); return r; }
function big(a, b){ return b > a ? b : a; }
function merge(a, b){
  a = obj(a); b = obj(b);
  var r = Object.assign({}, b, a), sa = obj(a.streak), sb = obj(b.streak);
  r.stats = stats(a.stats, b.stats); r.manualStats = stats(a.manualStats, b.manualStats);
  r.byCat = each(a.byCat, b.byCat, more); r.manualByCat = each(a.manualByCat, b.manualByCat, more); r.dayLog = each(a.dayLog, b.dayLog, more);
  ["missed", "manualMissed", "seenQuestionIds"].forEach(function(k){ r[k] = union(a[k], b[k]); });
  ["missedMeta", "manualMissedMeta"].forEach(function(k){ r[k] = each(a[k], b[k], function(x, y){ return (obj(y).count || 0) > (obj(x).count || 0) ? y : x; }); });
  r.badges = each(a.badges, b.badges, function(x, y){ return x || y; });
  r.overrides = each(a.overrides, b.overrides, function(x){ return x; });
  var later = String(sb.lastDate || "") > String(sa.lastDate || "") ? sb : sa;
  r.streak = {current:sa.lastDate === sb.lastDate ? Math.max(sa.current || 0, sb.current || 0) : later.current || 0, best:Math.max(sa.best || 0, sb.best || 0), lastDate:later.lastDate || null};
  var fa = obj(a.firstYear), fb = obj(b.firstYear);
  r.firstYear = {days:each(fa.days, fb.days, function(x, y){ return x || y; }), scores:each(fa.scores, fb.scores, big), checklist:obj(fa.checklist), games:Math.max(fa.games || 0, fb.games || 0)};
  return r;
}

/* ---------- sync ---------- */
function patch(o){ var a = acct(); if(a){ write(KEY, Object.assign(a, o)); } }
function expired(){ write(KEY, null); tell("You've been signed out. Your progress is still on this device."); }
function sync(keep, tries){
  var a = acct();
  if(!cfg || !app || !a) return Promise.resolve(false);
  if(busy){ again = true; return Promise.resolve(false); }
  busy = true; again = false; clearTimeout(timer);
  var mine = seq, sent = a.dirty, body = {rev:a.rev || 0};
  if(sent) body.data = app.get();
  var text = sent ? JSON.stringify(body.data).length : 0;
  return api("/sync", body, keep && text < 60000).then(function(d){
    if(d.status === 401){ busy = false; expired(); return false; }
    var now = acct();
    if(!now || now.token !== a.token){ busy = false; return false; }
    if(d.status === 409){
      if(d.data) app.set(merge(app.get(), d.data));
      patch({rev:d.rev || 0, dirty:true}); busy = false;
      return (tries || 0) < 3 ? sync(false, (tries || 0) + 1) : false;
    }
    if(!d.ok2){ busy = false; return false; }
    if(d.data){ app.set(now.dirty ? merge(app.get(), d.data) : d.data); }
    patch({rev:d.rev, user:d.user || now.user, dirty:sent ? seq !== mine : now.dirty, at:Date.now()});
    busy = false; tell();
    if(again || acct().dirty) later(1500);
    return true;
  }).catch(function(){ busy = false; return false; });
}
function later(ms){ clearTimeout(timer); timer = setTimeout(function(){ sync(); }, ms); }

window.WLAccount = {
  ready:ready, user:function(){ var a = acct(); return a && a.user; }, info:acct, merge:merge,
  inAppBrowser:inAppBrowser, begin:begin, finish:finish, listen:function(f){ listeners.push(f); },
  /* app.get() returns the live progress object; app.set(p) replaces it */
  attach:function(a){
    app = a;
    return ready.then(function(on){
      if(!on) return false;
      document.addEventListener("visibilitychange", function(){ var x = acct(); if(!x) return; if(document.visibilityState === "visible") sync(); else if(x.dirty) sync(true); });
      window.addEventListener("online", function(){ sync(); });
      sync(); return true;
    });
  },
  changed:function(){ seq++; if(!acct()) return; if(!acct().dirty) patch({dirty:true}); if(cfg) later(2500); },
  syncNow:function(){ return sync(); },
  update:function(p){ return api("/update", p).then(function(d){ if(d.status === 401) expired(); if(d.user){ patch({user:d.user}); tell(); } return !!d.user; }).catch(function(){ return false; }); },
  /* Signing out saves first, then the app clears this device, so a shared phone doesn't mix two people. */
  signOut:function(){
    return sync().then(function(ok){
      if(!ok || acct() && acct().dirty) return false;
      return api("/signout").then(function(d){ if(!d.ok2) return false; write(KEY, null); tell(); return true; });
    }).catch(function(){ return false; });
  },
  /* crew photo wall */
  call:function(path, body){ return api(path, body).then(function(d){ if(d.status === 401 && acct()) expired(); return d; }); },
  crewUrl:function(id){ return cfg.apiUrl.replace(/\/+$/, "") + "/crew/" + id + ".jpg"; },
  crewPhoto:function(id){ var a = acct(); return fetch(cfg.apiUrl.replace(/\/+$/, "") + "/crews/photo", {method:"POST", headers:{"Content-Type":"application/json", Authorization:"Bearer " + (a && a.token)}, body:JSON.stringify({id:id})}).then(function(r){ return r.ok ? r.blob() : null; }).catch(function(){ return null; }); },
  remove:function(){ return api("/delete").then(function(d){ if(!d.ok2) return false; write(KEY, null); tell(); return true; }).catch(function(){ return false; }); }
};
})();
