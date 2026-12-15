/* ---------- keeper: a store for a game whose players are in different homes (keeper add-on 1.0, Manifest 1.15, Kit request 14) ----------
   Taken from The Family Grapevine 0.1. A game gets it with "keeper": true (or {"app", "tab"}) in its spec. House rules K1 to K4:
   one player, the keeper, chooses where the family's data lives: this phone only ('local'), or a Google Sheet in the keeper's own
   account ('sheet'), through a small script the game shows them (KEEPER.script(), so nothing is fetched to set it up). The game
   contacts only that one address. Everything is locked with a family key (AES-GCM) before it leaves the phone; the key travels only
   after the # in the invite link, so the Sheet holds gibberish. The store only adds rows [seq, locked blob, time] and never changes
   them; the game works out its state from the rows (a fix is a new row). The data stays until the keeper deletes the Sheet.
   Use: KEEPER.ok() (this browser can lock data), KEEPER.newKey(), KEEPER.newId(n), await KEEPER.open({id, key, kind, url}),
   await KEEPER.put(obj) -> seq, await KEEPER.get(since) -> [{seq, at, data}] (rows that won't unlock are skipped),
   KEEPER.goodUrl(url), await KEEPER.check(url), KEEPER.script(), KEEPER.invite(base, extra), KEEPER.readInvite(text) -> {f, k, u, o},
   KEEPER.rows(since) (the raw locked rows [seq, blob, time], for a backup or the game's own unlocking with KEEPER.unseal), KEEPER.close(). The game's own rules (who may fix what, the family log,
   trust in the keeper) stay in its APP CODE. */
const KEEPER=(()=>{
  const APP=SPEC.keeper.app,TAB=SPEC.keeper.tab,LIMIT=8000;
  const enc=new TextEncoder(),dec=new TextDecoder();
  const b64=u=>{let s='';for(const x of u)s+=String.fromCharCode(x);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
  const unb64=s=>{s=String(s).replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';const b=atob(s);return Uint8Array.from(b,c=>c.charCodeAt(0))};
  const isId=s=>typeof s==='string'&&/^[a-z0-9]{6,32}$/.test(s);
  let ck=null,fam={id:'',kind:'local',url:'',key:''};
  const ok=()=>!!(window.crypto&&crypto.subtle);
  const newKey=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
  const newId=n=>{const c='abcdefghijkmnpqrstuvwxyz23456789',a=new Uint8Array(n||12);crypto.getRandomValues(a);let s='';for(const x of a)s+=c[x%c.length];return s};
  /* only a Google Apps Script web app address: the one place a keeper's Sheet answers */
  const goodUrl=u=>typeof u==='string'&&/^https:\/\/script\.google(usercontent)?\.com\/[A-Za-z0-9_\-\/.?=&%]+$/.test(u)&&u.length<400;
  async function open(o){
    if(!o||!isId(o.id)||typeof o.key!=='string')throw new Error('That family is missing its key.');
    const kind=o.kind==='sheet'?'sheet':'local';
    if(kind==='sheet'&&!goodUrl(o.url))throw new Error('That isn’t a Web app address.');
    ck=await crypto.subtle.importKey('raw',unb64(o.key),'AES-GCM',false,['encrypt','decrypt']);
    fam={id:o.id,kind,url:kind==='sheet'?o.url:'',key:o.key};
  }
  function close(){ck=null;fam={id:'',kind:'local',url:'',key:''}}
  async function seal(obj){
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(fam.id)},ck,enc.encode(JSON.stringify(obj))));
    const u=new Uint8Array(12+ct.length);u.set(iv);u.set(ct,12);return b64(u)}
  async function unseal(blob){
    const u=unb64(blob);const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:u.slice(0,12),additionalData:enc.encode(fam.id)},ck,u.slice(12));
    return JSON.parse(dec.decode(pt))}
  /* the keeper's script answers {ok, app, ...}; anything else isn't this game's store */
  async function call(url,o){
    const ac=window.AbortController?new AbortController():null,t=setTimeout(()=>ac&&ac.abort(),15000);
    try{const res=await fetch(url,Object.assign({signal:ac&&ac.signal,redirect:'follow',cache:'no-store'},o||{}));
      const j=await res.json();if(!j||j.app!==APP)throw new Error('That address isn’t a '+SPEC.name+' store.');
      if(!j.ok)throw new Error(j.err==='busy'?'The store is busy. Try again in a minute.':'The store turned that down.');return j}
    finally{clearTimeout(t)}}
  const STORES={
    local:{
      async get(f,since){return store.json('ev:'+f,[]).filter(r=>Array.isArray(r)&&r[0]>since)},
      async put(f,b){const rows=store.json('ev:'+f,[]);const seq=rows.length?rows[rows.length-1][0]+1:1;rows.push([seq,b,Date.now()]);
        store.set('ev:'+f,JSON.stringify(rows));if(!store.ok)throw new Error('This browser isn’t keeping anything.');return seq}},
    sheet:{
      async get(f,since){const r=await call(fam.url+(fam.url.includes('?')?'&':'?')+'f='+f+'&since='+since);return Array.isArray(r.rows)?r.rows:[]},
      async put(f,b){const r=await call(fam.url,{method:'POST',body:JSON.stringify({f,b})});return r.seq}}};
  const rows=since=>STORES[fam.kind].get(fam.id,+since||0);
  async function get(since){
    const out=[];
    for(const r of (await rows(since)).filter(r=>Array.isArray(r)&&typeof r[1]==='string').sort((a,b)=>a[0]-b[0])){
      let data;try{data=await unseal(r[1])}catch(x){continue}
      out.push({seq:+r[0]||0,at:+r[2]||0,data});
    }
    return out;
  }
  async function put(obj){
    if(!ck)throw new Error('No family is open.');
    const b=await seal(obj);if(b.length>LIMIT)throw new Error('That’s too long.');
    return STORES[fam.kind].put(fam.id,b);
  }
  const check=url=>call(url+(url.includes('?')?'&':'?')+'f=check&since=0');
  /* the invite link: the family's id, key and store address after the #, which browsers never send to a server */
  function invite(base,extra){return base+'#j='+b64(enc.encode(JSON.stringify(Object.assign({},extra||{},{f:fam.id,k:fam.key,u:fam.url}))))}
  function readInvite(s){
    const m=String(s||'').match(/#j=([A-Za-z0-9_-]+)/);if(!m)return null;
    try{const o=JSON.parse(dec.decode(unb64(m[1])));if(!o||!isId(o.f)||typeof o.k!=='string'||unb64(o.k).length!==32)return null;
      if(o.u&&!goodUrl(o.u))return null;return{f:o.f,k:o.k,u:o.u||'',o}}catch(e){return null}}
  /* the script the keeper pastes into their Sheet's Apps Script and publishes as a web app */
  const script=()=>`/** @OnlyCurrentDoc */
/* ${SPEC.name}: a family's store, kept in this Google Sheet.
   It keeps locked rows only (the family key never comes here), so it can't read them.
   Publish: Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
   Code licensed under GPL-3.0. */
var PER_MIN = 60;
function sheet_() {
  var s = SpreadsheetApp.getActive();
  if (!s) throw new Error('Open this script from the Sheet: Extensions > Apps Script.');
  return s.getSheetByName('${TAB}') || s.insertSheet('${TAB}');
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet(e) {
  var p = e.parameter || {}, f = String(p.f || ''), since = Number(p.since) || 0, rows = [];
  if (!/^[a-z0-9]{8,32}$/.test(f)) return out_({ok: true, app: '${APP}', rows: rows});
  var sh = sheet_(), n = sh.getLastRow();
  if (n) sh.getRange(1, 1, n, 4).getValues().forEach(function (r) {
    if (r[1] === f && r[0] > since) rows.push([r[0], String(r[2]).slice(1), new Date(r[3]).getTime()]);
  });
  return out_({ok: true, app: '${APP}', rows: rows});
}
function doPost(e) {
  var b; try { b = JSON.parse(e.postData.contents); } catch (x) { return out_({ok: false, app: '${APP}', err: 'bad'}); }
  var f = String(b.f || ''), blob = String(b.b || '');
  if (!/^[a-z0-9]{8,32}$/.test(f) || !/^[A-Za-z0-9_-]{20,${LIMIT}}$/.test(blob)) return out_({ok: false, app: '${APP}', err: 'bad'});
  var c = CacheService.getScriptCache(), k = Number(c.get('n' + f) || 0);
  if (k >= PER_MIN) return out_({ok: false, app: '${APP}', err: 'busy'});
  c.put('n' + f, String(k + 1), 60);
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { var sh = sheet_(), seq = sh.getLastRow() + 1; sh.appendRow([seq, f, 'x' + blob, new Date()]); return out_({ok: true, app: '${APP}', seq: seq}); }
  finally { lock.releaseLock(); }
}`;
  return{ok,newKey,newId,goodUrl,open,close,put,get,rows,check,invite,readInvite,script,b64,unb64,seal,unseal,
    get isOpen(){return!!ck},get kind(){return fam.kind},get url(){return fam.url},get id(){return fam.id}};
})();
