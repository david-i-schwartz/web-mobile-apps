/* Web folders: what an app needs to live at a web address and go on a phone's Home Screen.
   webFolder(html, info) -> {files: {name: text}, icons: [{name, size}]}   index.html, manifest.webmanifest, sw.js (+ icons to draw)
   iconPixels(size, code, accent) -> RGBA pixels of a bead-letter icon      (Node turns them into PNG with pngFrom; the page uses a canvas)
   siteIconPixels(size, accent, logo) -> RGBA pixels of the front page's icon: a 3 x 3 grid of beads, or the site's bead logo (SITE_ICONS lists the files)
   siteIndex(site, apps) -> the front page listing the apps (grouped under headings when site.sections is set)
   groupApps(sections, apps) -> [{name, id, blurb, apps}] for those headings
   zip(files) -> a .zip (stored, not compressed) of [{name, data: Uint8Array}]
   Works for apps the generator made and for apps it didn't (FIG, BIG): those get the Home Screen helper added. */
(function(root){
'use strict';
const G=root.AppGen||(typeof require!=='undefined'?require('./generate.js'):null);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rgbOf=h=>{const n=parseInt(h.slice(1),16);return[(n>>16)&255,(n>>8)&255,n&255]};
const lum=h=>{const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};const[r,g,b]=rgbOf(h);return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b)};
const contrast=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)};
const inkFor=h=>{const d='#'+rgbOf(h).map(v=>Math.round(v*0.16).toString(16).padStart(2,'0')).join('');return contrast(h,'#FFFFFF')>=contrast(h,d)?'#FFFFFF':d};
const hash=s=>{let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)}return(h>>>0).toString(36)};

/* ---------- icons: the app's short name in beads, on its accent colour. A 5 x 7 letter shape drawn for this kit ---------- */
const FONT={A:'01110100011000111111100011000110001',B:'11110100011000111110100011000111110',C:'01110100011000010000100001000101110',D:'11110100011000110001100011000111110',
  E:'11111100001000011110100001000011111',F:'11111100001000011110100001000010000',G:'01110100011000010111100011000101111',H:'10001100011000111111100011000110001',
  I:'01110001000010000100001000010001110',J:'00111000100001000010000101001001100',K:'10001100101010011000101001001010001',L:'10000100001000010000100001000011111',
  M:'10001110111010110101100011000110001',N:'10001100011100110101100111000110001',O:'01110100011000110001100011000101110',P:'11110100011000111110100001000010000',
  Q:'01110100011000110001101011001001101',R:'11110100011000111110101001001010001',S:'01111100001000001110000010000111110',T:'11111001000010000100001000010000100',
  U:'10001100011000110001100011000101110',V:'10001100011000110001100010101000100',W:'10001100011000110101101011010101010',X:'10001100010101000100010101000110001',
  Y:'10001100010101000100001000010000100',Z:'11111000010001000100010001000011111','0':'01110100011001110101110011000101110','1':'00100011000010000100001000010001110',
  '2':'01110100010000100010001000100011111','3':'11111000100010000010000011000101110','4':'00010001100101010010111110001000010','5':'11111100001111000001000011000101110',
  '6':'00110010001000011110100011000101110','7':'11111000010001000100010000100001000','8':'01110100011000101110100011000101110','9':'01110100011000101111000010001001100'};
function iconBase(size,accent){
  const px=new Uint8ClampedArray(size*size*4),bg=rgbOf(accent);
  for(let i=0;i<size*size;i++){px[i*4]=bg[0];px[i*4+1]=bg[1];px[i*4+2]=bg[2];px[i*4+3]=255}
  return px;
}
function bead(px,size,ink,cx,cy,R,H){   /* a bead: a disc with a hole, with soft edges */
  for(let y=Math.max(0,Math.floor(cy-R-1));y<=Math.min(size-1,Math.ceil(cy+R+1));y++)for(let x=Math.max(0,Math.floor(cx-R-1));x<=Math.min(size-1,Math.ceil(cx+R+1));x++){
    const d=Math.hypot(x+0.5-cx,y+0.5-cy),a=Math.max(0,Math.min(1,R+0.5-d))-Math.max(0,Math.min(1,H+0.5-d));if(a<=0)continue;
    const k=(y*size+x)*4;for(let c=0;c<3;c++)px[k+c]=Math.round(px[k+c]*(1-a)+ink[c]*a)}
}
function iconPixels(size,code,accent){
  const px=iconBase(size,accent),ink=rgbOf(inkFor(accent));
  const chars=String(code).toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6).split('').filter(c=>FONT[c]);
  if(!chars.length)return px;
  const cols=chars.length*6-1,cell=Math.min(size*0.74/cols,size*0.56/7),ox=(size-cols*cell)/2,oy=(size-7*cell)/2,R=0.47*cell,H=0.15*cell;
  chars.forEach((ch,i)=>{const f=FONT[ch];for(let r=0;r<7;r++)for(let c=0;c<5;c++)if(f[r*5+c]==='1')bead(px,size,ink,ox+(i*6+c+0.5)*cell,oy+(r+0.5)*cell,R,H)});
  return px;
}
/* the front page's own icon, so it doesn't borrow an app's: nine beads in a 3 x 3 grid (the usual "apps" sign) on the
   site's accent colour. It stays inside the middle 80% circle, so Android can crop it to any shape. */
function siteIconPixels(size,accent,logo){
  if(logo){   /* 1.21: a site with a bead logo has it as its icon, on white; logo = {short, colours} */
    const px=iconBase(size,'#FFFFFF'),L=logoBeads(logo.short,logo.colours);if(!L)return px;
    const cell=Math.min(size*0.74/L.cols,size*0.56/7),ox=(size-L.cols*cell)/2,oy=(size-7*cell)/2;
    for(const b of L.beads)bead(px,size,rgbOf(b.colour),ox+(b.x+0.5)*cell,oy+(b.y+0.5)*cell,0.51*cell,0.13*cell);
    return px}
  const px=iconBase(size,accent),ink=rgbOf(inkFor(accent)),step=0.2*size,R=0.075*size,H=0.024*size;
  for(let r=-1;r<=1;r++)for(let c=-1;c<=1;c++)bead(px,size,ink,size/2+c*step,size/2+r*step,R,H);
  return px;
}
/* ---------- 1.19: a site's logo: its short name in fuse beads, one hole through each, with the letters of the icons. Its colours are the
   category tiles' own, sorted by hue and swept across the letters, so a new category adds its colour by itself. Each colour also
   has a lighter one for dark mode. "logo": true in site.json's "app" turns it on. ---------- */
const hueOf=h=>{const[r,g,b]=rgbOf(h).map(v=>v/255),m=Math.max(r,g,b),d=m-Math.min(r,g,b);return d?((m===r?(g-b)/d+6:m===g?(b-r)/d+2:(r-g)/d+4)*60)%360:0};
const litFor=h=>{let c=rgbOf(h);for(let i=0;i<20&&contrast('#'+c.map(v=>v.toString(16).padStart(2,'0')).join(''),'#1C2029')<5.5;i++)c=c.map(v=>Math.round(v+(255-v)*0.12));return'#'+c.map(v=>v.toString(16).padStart(2,'0')).join('')};
function logoBeads(name,colours){
  const chars=String(name).toUpperCase().split('').filter(c=>FONT[c]).slice(0,6),cols=chars.length*6-1;if(!chars.length)return null;
  const paint=[...new Set((colours||[]).filter(c=>/^#[0-9a-f]{6}$/i.test(c)).map(c=>c.toUpperCase()))].sort((a,b)=>hueOf(a)-hueOf(b)||(a<b?-1:1));if(!paint.length)paint.push('#3D4FB5');
  const beads=[],span=cols+6;   /* the sweep leans: a column to the right or a row down is one step */
  chars.forEach((ch,i)=>{const f=FONT[ch];for(let y=0;y<7;y++)for(let c=0;c<5;c++)if(f[y*5+c]==='1'){const x=i*6+c;
    beads.push({x,y,colour:paint[Math.min(paint.length-1,Math.floor((x+y)*paint.length/span))]})}});
  return{cols,paint,beads};
}
function logoSvg(name,colours){
  const L=logoBeads(name,colours);if(!L)return'';
  const{cols,paint,beads}=L,by=paint.map(()=>'');
  for(const{x,y,colour}of beads)by[paint.indexOf(colour)]+=`M${x*10} ${y*10+5}a5 5 0 1 0 10 0a5 5 0 1 0-10 0m3.8 0a1.2 1.2 0 1 1 2.4 0a1.2 1.2 0 1 1-2.4 0`;
  return`<svg class="rb-logo" viewBox="-.5 -.5 ${cols*10+1} 71" fill-rule="evenodd" aria-hidden="true">${by.map((d,i)=>d&&`<path style="--c:${paint[i]};--d:${litFor(paint[i])}" d="${d}"/>`).join('')}</svg>`;
}
/* ---------- PNG and ZIP, small and dependency-free (PNG compression comes from Node's zlib, passed in) ---------- */
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc32=b=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0};
function pngFrom(px,size,deflate){
  const raw=new Uint8Array(size*(size*4+1));for(let y=0;y<size;y++){raw[y*(size*4+1)]=0;raw.set(px.subarray(y*size*4,(y+1)*size*4),y*(size*4+1)+1)}
  const chunk=(type,data)=>{const b=new Uint8Array(12+data.length),v=new DataView(b.buffer);v.setUint32(0,data.length);for(let i=0;i<4;i++)b[4+i]=type.charCodeAt(i);
    b.set(data,8);v.setUint32(8+data.length,crc32(b.subarray(4,8+data.length)));return b};
  const ih=new Uint8Array(13),iv=new DataView(ih.buffer);iv.setUint32(0,size);iv.setUint32(4,size);ih[8]=8;ih[9]=6;
  const parts=[new Uint8Array([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',new Uint8Array(deflate(raw))),chunk('IEND',new Uint8Array(0))];
  const out=new Uint8Array(parts.reduce((a,p)=>a+p.length,0));let o=0;for(const p of parts){out.set(p,o);o+=p.length}return out;
}
const utf8=s=>new TextEncoder().encode(s);
function zip(files){
  const d=new Date(),time=(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1),date=((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate();
  const local=[],central=[];let off=0;
  for(const f of files){
    const name=utf8(f.name),data=typeof f.data==='string'?utf8(f.data):f.data,crc=crc32(data);
    const h=new Uint8Array(30+name.length),v=new DataView(h.buffer);
    v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x0800,true);v.setUint16(8,0,true);v.setUint16(10,time,true);v.setUint16(12,date,true);
    v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,name.length,true);h.set(name,30);
    const c=new Uint8Array(46+name.length),w=new DataView(c.buffer);
    w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x0800,true);w.setUint16(12,time,true);w.setUint16(14,date,true);
    w.setUint32(16,crc,true);w.setUint32(20,data.length,true);w.setUint32(24,data.length,true);w.setUint16(28,name.length,true);w.setUint32(42,off,true);c.set(name,46);
    local.push(h,data);central.push(c);off+=h.length+data.length;
  }
  const size=central.reduce((a,c)=>a+c.length,0),end=new Uint8Array(22),e=new DataView(end.buffer);
  e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,size,true);e.setUint32(16,off,true);
  const all=[...local,...central,end],out=new Uint8Array(all.reduce((a,p)=>a+p.length,0));let o=0;for(const p of all){out.set(p,o);o+=p.length}return out;
}

/* ---------- what an app is called and how it looks, from its spec or from its page ---------- */
function infoOf(html,given){
  const r=G.readApp(html),g=given||{};
  if(!r.error){const s=r.spec;return{generated:true,spec:s,code:g.code||s.code,name:g.name||s.name,tagline:g.tagline||s.tagline,accent:g.accent||s.accent,url:g.url||s.homeUrl||'',oldCodes:oldCodes(s.code,[s.oldCodes,g.oldCodes])}}
  const t=(html.match(/<title>([^<]*)<\/title>/)||[])[1]||'';const m=t.match(/^\s*([A-Z0-9]{2,6}):\s*(.+)$/);
  const ac=(html.match(/--accent:\s*(#[0-9a-fA-F]{6})/)||[])[1]||'#0E7C7B';
  const tag=((html.match(/<\/h1>\s*<p[^>]*>([\s\S]*?)<\/p>/)||[])[1]||'').replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim();
  return{generated:false,code:g.code||(m?m[1]:'APP'),name:g.name||(m?m[2].trim():t.trim()||'App'),tagline:g.tagline||tag,accent:(g.accent||ac).toUpperCase(),url:g.url||'',oldCodes:oldCodes(g.code||(m?m[1]:'APP'),[g.oldCodes])};
}
/* 1.24 (Kit request 30): the codes an app had before, from its spec and from "oldCodes" in site.json, so its offline helper can clear the copies saved under them */
function oldCodes(code,lists){return[...new Set(lists.flatMap(l=>Array.isArray(l)?l:[]).map(c=>String(c).toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6)).filter(c=>c.length>=2&&c!==String(code).toUpperCase()))]}

/* ---------- Share target (1.10.1) ----------
   An app's entry in site.json can have "shareTarget": {"files": ["audio/*", ".m4a", ...]}: MIME types or extensions. On Android an
   installed app then shows up in other apps' Share sheet for those kinds of file. The manifest gets share_target (a POST to
   ./share-target, multipart, the field "files"). sw.js keeps what arrives in the cache "<code>:shared" (one Response per file, with
   X-Name and X-Shared-At headers; a shared file's own modified time is not sent by Android, so the app uses X-Shared-At) and answers with a 303 to the app's start page and ?shared=1. The app takes the files
   from that cache when it opens and deletes the cache. The name doesn't start with "<code>-", so the offline helper's clean-up leaves
   it alone. Chrome on Android and ChromeOS, installed apps only; not iPhone or iPad. Nothing is sent anywhere. */
const SHARE_OK=/^(\.[a-z0-9]{1,8}|[a-z0-9][a-z0-9.+-]*\/(\*|[a-z0-9][a-z0-9.+-]*))$/i;
function shareOf(given,code){
  const s=given&&given.shareTarget;if(!s)return null;
  const list=Array.isArray(s)?s:Array.isArray(s.files)?s.files:[];
  const accept=[...new Set(list.map(String).filter(x=>SHARE_OK.test(x)))];
  return accept.length?{accept,cache:String(code).toLowerCase()+':shared'}:null;
}
function shareSw(share){
  return `/* Share target: files sent to this app from another app's Share sheet arrive as a POST to ./share-target. Keep them in the cache ${share.cache}, then open the app, which takes them and deletes the cache. */
const SHARED='${share.cache}';
self.addEventListener('fetch',e=>{
  if(e.request.method!=='POST'||new URL(e.request.url).pathname!==new URL('share-target',self.registration.scope).pathname)return;
  e.respondWith((async()=>{
    try{
      const fd=await e.request.formData(),list=fd.getAll('files').filter(f=>f&&typeof f==='object'&&typeof f.name==='string'),at=String(Date.now());
      await caches.delete(SHARED);const c=await caches.open(SHARED);let n=0;
      for(const f of list)await c.put('shared/'+(n++),new Response(f,{headers:{'Content-Type':f.type||'application/octet-stream','X-Name':encodeURIComponent(f.name),'X-Shared-At':at}}));
    }catch(err){}
    return Response.redirect(self.registration.scope+'?shared=1',303);
  })());
});
`;
}

/* ---------- one app's web folder ---------- */
const HOME_JS_NAME='core/home.js',RIBBON_JS_NAME='core/ribbon.js';
/* ---------- 1.18: the ribbon. One bar, the same on the front page, a category page, an app and a game: the way back at the left, the
   page's own part in the middle (a site page's buttons, or an app's name), and Share at the right end.
   o = {kind: 'site'|'app'|'game', label, full, logo, back:{url,short,name,logo}, middle: html, share:{short,url,title,text,note} or null}. 1.19: a site's bead
   logo (logoSvg) sits at the left end of its front page's bar, and stands in for the short name in ‹ everywhere else. The colours
   are its own, so an app's styles don't change it. Share is left out unless the site has a public address and "share": true in
   site.json; an app's entry can say "share": false. ---------- */
const RIBBON_CSS=`#ribbon{--rb:#fff;--rbi:#1D2230;--rbl:#D5DAE3;--rbc:#E3E8EF;--rba:#3D4FB5;--rbm:#5B6375;position:sticky;top:0;left:0;right:0;z-index:50;flex:none;margin:0;padding:env(safe-area-inset-top,0px) 0 0;background:var(--rb);color:var(--rbi);border:0;border-bottom:1px solid var(--rbl);border-radius:0;box-shadow:none;font:16px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:left;letter-spacing:normal;box-sizing:border-box;max-width:none;user-select:none;-webkit-user-select:none}
#ribbon *{box-sizing:border-box}#ribbon [hidden]{display:none!important}
#ribbon.in-app{position:relative}#ribbon.in-game{position:fixed}
#ribbon .rb-row{display:flex;align-items:center;gap:4px;max-width:760px;margin:0 auto;padding:4px 8px}
#ribbon.in-app .rb-row{max-width:1180px}
#ribbon .rb-row>a,#ribbon .rb-row>button,#ribbon-share .rb-b{display:inline-flex;align-items:center;justify-content:center;gap:6px;width:auto;min-width:44px;height:44px;min-height:44px;margin:0;padding:0 12px;border:0;border-radius:10px;background:none;box-shadow:none;color:var(--rbi);font:650 16px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;letter-spacing:normal;text-transform:none;text-decoration:none;white-space:nowrap;cursor:pointer;flex:none}
#ribbon .rb-mid{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:center;color:var(--rbm);font-size:15px}#ribbon .rb-mid b{color:var(--rbi)}
#ribbon svg{width:20px;height:20px;flex:none;display:block}
#ribbon .rb-row>button[aria-expanded="true"]{background:var(--rbi);color:var(--rb)}
#ribbon .rb-row>a:hover,#ribbon .rb-row>button[aria-expanded="false"]:hover,#ribbon-share .rb-b:hover{background:var(--rbc)}
#ribbon a:focus-visible,#ribbon button:focus-visible,#ribbon input:focus-visible{outline:3px solid var(--rba);outline-offset:-2px}
#ribbon-share{position:absolute;right:8px;top:calc(100% + 6px);width:min(360px,calc(100vw - 16px));padding:14px;background:var(--rb);color:var(--rbi);border:1px solid var(--rbl);border-radius:14px;box-shadow:0 10px 32px rgba(0,0,0,.28);font-size:15px}
#ribbon-share p{margin:0 0 10px;font-size:15px;line-height:1.4;color:var(--rbi)}#ribbon-share .rb-h{font-weight:700;font-size:17px;margin-bottom:4px}#ribbon-share .rb-s{color:var(--rbm);font-size:14px;margin:10px 0 0;min-height:1.4em}
#ribbon-share input{display:block;width:100%;height:44px;margin:0 0 10px;padding:0 10px;border:1px solid var(--rbl);border-radius:10px;background:var(--rbc);color:var(--rbi);font:16px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
#ribbon-share .rb-acts{display:flex;flex-wrap:wrap;gap:8px}#ribbon-share .rb-b{border:1px solid var(--rbl)}
#ribbon .rb-sp{flex:1}
#ribbon .rb-logo{width:auto;height:20px;overflow:visible}#ribbon .rb-home{display:inline-flex;align-items:center;flex:none;height:44px;padding:0 10px 0 4px}#ribbon .rb-home .rb-logo{height:30px}#ribbon .rb-logo path{fill:var(--c);stroke:var(--c);stroke-width:.8}
@media (max-width:480px){#ribbon .rb-home{padding:0 4px 0 6px}#ribbon .rb-home .rb-logo{height:24px}#ribbon .rb-row{gap:0;padding:4px}#ribbon .rb-row>a,#ribbon .rb-row>button{padding:0 9px;font-size:15px;gap:5px}}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) #ribbon{--rb:#1C2029;--rbi:#E7EAF0;--rbl:#2E3442;--rbc:#262B36;--rba:#8FA0FF;--rbm:#9AA3B5}:root:not([data-theme="light"]) #ribbon .rb-logo path{fill:var(--d);stroke:var(--d)}}
:root[data-theme="dark"] #ribbon{--rb:#1C2029;--rbi:#E7EAF0;--rbl:#2E3442;--rbc:#262B36;--rba:#8FA0FF;--rbm:#9AA3B5}:root[data-theme="dark"] #ribbon .rb-logo path{fill:var(--d);stroke:var(--d)}
@media print{#ribbon{display:none}}`;
/* 1.22: the bar on a site's own pages (not in apps): Instructions, Saves, Credits and Share are each an icon over a small word. fit1 to
   fit5 are the steps fit() takes, in turn, while the bar is wider than the screen: tighter, no logo of its own, ‹ alone, icons alone */
const SITE_BAR_CSS=`#ribbon .full>button:not(.rb-new){flex-direction:column;gap:3px;padding:0 5px;font-size:11px;font-weight:600}
#ribbon .two .rb-back{padding:0 4px 0 6px}#ribbon .two .rb-logo,#ribbon .two .rb-home .rb-logo{height:20px}
#ribbon .fit1>button:not(.rb-new){padding:0 3px}#ribbon .fit1 .rb-home{padding:0 2px 0 4px}#ribbon .fit1 .rb-home .rb-logo{height:20px}#ribbon .two.fit1 .rb-logo,#ribbon .two.fit1 .rb-home .rb-logo{height:17px}
#ribbon .fit2>button:not(.rb-new){padding:0 1px}#ribbon .fit2>.rb-back{padding:0 2px 0 4px}#ribbon .two.fit2 .rb-logo,#ribbon .two.fit2 .rb-home .rb-logo{height:15px}
#ribbon .fit3>.rb-home{display:none}#ribbon .fit3 .rb-back .rb-logo{height:16px}
#ribbon .fit4>.rb-back .rb-logo{display:none}
#ribbon .fit5 .rb-w{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}`;
/* three joined dots, not the square with an arrow: that one is the iPhone's own Share, which the Home Screen steps point to */
const SHARE_SVG='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="6" cy="12" r="2.6"/><circle cx="17.5" cy="5.5" r="2.6"/><circle cx="17.5" cy="18.5" r="2.6"/><path d="M8.4 10.7l6.8-3.9M8.4 13.3l6.8 3.9"/></svg>';
/* 1.22: drawn to match Share: an open book, a disk and two people */
const barIcon=d=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const BAR_ICONS={instructions:barIcon('<path d="M12 6.5C10 5 7 4.5 3 4.8v13.4c4-.3 7 .2 9 1.8 2-1.6 5-2.1 9-1.8V4.8c-4-.3-7 .2-9 1.7z"/><path d="M12 6.5V20"/>'),
  saves:barIcon('<path d="M6 4h10l4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>'),
  credits:barIcon('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 2.6-6.3 6.5-6.3s6.5 2.3 6.5 6.3"/><path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14.3c2.3.8 3.5 2.8 3.5 5.7"/>')};
const barButton=(id,word)=>`<button type="button" aria-expanded="false" aria-controls="${id}">${BAR_ICONS[id]}<span class="rb-w">${word}</span></button>`;
function ribbon(o){
  const s=o.share,what=s?esc(s.short):'';
  return`<nav id="ribbon" class="sitebar${o.kind==='site'?'':' in-app'+(o.kind==='game'?' in-game':'')}" aria-label="${esc(o.label)}">
  <div class="rb-row${o.full?' full':''}${o.logo&&o.back&&o.back.logo?' two':''}">${o.back?`<a class="rb-back" href="${esc(o.back.url)}"${o.back.name||o.back.logo?` aria-label="Back to ${esc(o.back.logo?o.back.short+(o.back.name?', '+o.back.name:''):o.back.name)}"`:''}>‹ ${o.back.logo||esc(o.back.short)}</a>`:''}${o.logo?`<span class="rb-home" role="img" aria-label="${esc(o.label)} logo">${o.logo}</span>`:''}${o.middle||'<span class="rb-sp"></span>'}${s?`<button type="button" class="rb-share" data-share aria-expanded="false" aria-label="Share ${what}" data-url="${esc(s.url)}" data-title="${esc(s.title)}" data-text="${esc(s.text||'')}">${SHARE_SVG}<span class="rb-w">Share</span></button>`:''}</div>${s?`
  <div id="ribbon-share" role="group" aria-label="Share ${what}" hidden>
    <p class="rb-h">Share ${what}</p>
    <p>${s.note||`This sends a link that opens ${what}. Nothing you’ve made or saved goes with it.`}</p>
    <input type="text" readonly value="${esc(s.url)}" aria-label="Link to ${what}">
    <div class="rb-acts"><button type="button" class="rb-b" data-by="copy">Copy Link</button><a class="rb-b" data-by="email" href="#">Email</a><a class="rb-b" data-by="text" href="#">Text Message</a><button type="button" class="rb-b" data-by="close">Close</button></div>
    <p class="rb-s" role="status"></p>
  </div>`:''}
</nav>`;
}
const ribbonJs=files=>files[RIBBON_JS_NAME].replace(/<\/script/gi,'<\\/script').replace(/<!--/g,'<\\!--')+'\nsiteRibbon();';
function webFolder(html,given,files){
  const info=infoOf(html,given),ink=inkFor(info.accent);
  const head=`<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta name="apple-mobile-web-app-title" content="${esc(info.code)}">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
`;
  /* apps the generator didn't make get the Home Screen helper; script text is made safe for a <script> block */
  const mark='hh-'+'helper';   /* written in two parts so this file, embedded in the generator page, never looks like a page that has it */
  const helper=info.generated||html.includes(`id="${mark}"`)?'':`<script id="${mark}">/* Home Screen helper from Manifest ${G.GEN_VERSION} */
(function(){${files[HOME_JS_NAME].replace(/<\/script/gi,'<\\/script').replace(/<!--/g,'<\\!--')}
homeHint({code:${JSON.stringify(info.code)},name:${JSON.stringify(info.name)},url:${JSON.stringify(info.url)},key:${JSON.stringify(info.code.toLowerCase()+':')}});})();
</script>
`;
  /* a site with a launcher (DIS) tells each app where it is, so the Home Screen helper can offer it and lead back to it */
  const hub=given&&given.hub?`<script>window.HOME_HUB=${JSON.stringify(given.hub).replace(/</g,'\\u003c')};</script>\n`:'';
  const sw=`<script>if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(function(){});</script>\n`;
  /* 1.15.1: an app with no tab icon of its own (FIG, BIG and other apps the generator didn't make) gets its Home Screen icon as the tab icon,
     so browsers don't ask the site for a missing /favicon.ico */
  const tab=/<link\b[^>]*\brel\s*=\s*["']?(?:shortcut\s+)?icon\b/i.test(html)?'':'<link rel="icon" href="icon-192.png" sizes="192x192">\n';
  let page=html;
  /* 1.18: the ribbon, first thing in the body. The app's own file isn't changed */
  if(given&&given.ribbon){const r=given.ribbon,game=info.generated&&info.spec.kind==='game';
    const nav=ribbon({kind:game?'game':'app',label:info.code,back:r.back,middle:`<span class="rb-mid"><b>${esc(info.code)}</b><span class="rb-n"> ${esc(info.name)}</span></span>`,
      share:r.share&&info.url?{short:info.code,url:info.url,title:`${info.code}: ${info.name}`,text:info.tagline||''}:null});
    const put='<style id="ribbon-css">'+RIBBON_CSS+'</style>\n<noscript><style>#ribbon.in-game,#ribbon .rb-share{display:none!important}</style></noscript>\n'+nav+'\n<script>(function(){'+ribbonJs(files)+'})();</script>\n';
    const m=/<body\b[^>]*>/i.exec(page);if(!m)throw new Error(info.code+' has no <body> tag to put the ribbon in');
    page=page.slice(0,m.index+m[0].length)+'\n'+put+page.slice(m.index+m[0].length)}
  page=page.includes('</head>')?page.replace('</head>',head+tab+hub+'</head>'):head+tab+hub+page;
  const at=page.lastIndexOf('</body>');page=at<0?page+helper+sw:page.slice(0,at)+helper+sw+page.slice(at);
  const manifest={name:`${info.code}: ${info.name}`,short_name:info.code,description:info.tagline||undefined,start_url:'./',scope:'./',display:'standalone',
    background_color:'#F3F5F8',theme_color:info.accent,icons:[{src:'icon-192.png',sizes:'192x192',type:'image/png'},{src:'icon-512.png',sizes:'512x512',type:'image/png'},
    {src:'icon-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'}]};
  const share=shareOf(given,info.code);
  if(share)manifest.share_target={action:'./share-target',method:'POST',enctype:'multipart/form-data',params:{files:[{name:'files',accept:share.accept}]}};
  const cache=info.code.toLowerCase()+'-'+hash(page);
  /* 1.13.1: on a very weak signal the app's own page (its start page and the files in FILES) waits at most 3 seconds for the
     network, then opens from the saved copy while the download finishes in the background for next time. With no saved copy yet
     it keeps waiting for the network. Everything else (other same-site requests, other sites, POSTs, WebSockets, WebRTC) is
     handled exactly as before or not touched at all: a service worker never sees WebSocket or WebRTC traffic. */
  const swText=`/* ${info.code}'s offline helper: keeps a copy so the Home Screen app opens without a connection, and fetches new versions when online.
   On a very weak signal the app's own page waits at most 3 seconds for the network, then opens from the saved copy (Manifest ${G.GEN_VERSION}).
   Only the app's own files get the time limit; other requests go to the network as before, and requests to other sites are never touched. */
const CACHE='${cache}',FILES=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./apple-touch-icon.png'],WAIT=3000;
const OWN=new Set(FILES.map(f=>new URL(f,self.registration.scope).pathname));
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&${info.oldCodes.length?`[${[info.code,...info.oldCodes].map(c=>`'${c.toLowerCase()}-'`).join(',')}].some(p=>k.startsWith(p))`:`k.startsWith('${info.code.toLowerCase()}-')`}).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  let keep=Promise.resolve();
  const net=fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();keep=caches.open(CACHE).then(c=>c.put(e.request,copy)).catch(()=>{})}return r});
  /* 1.23: its own copy first: the site's helper (OFFLINE_SW) may hold an older one */
  const mine=(k,o)=>caches.open(CACHE).then(c=>c.match(k,o)).then(r=>r||caches.match(k,o));
  const saved=()=>mine(e.request,{ignoreSearch:true}).then(r=>r||mine('./index.html'));
  if(e.request.mode!=='navigate'&&!OWN.has(new URL(e.request.url).pathname)){e.respondWith(net.catch(saved));return}
  /* the app's own page: whichever comes first, the network or (after WAIT ms, if there is one) the saved copy; the download goes on to refresh the copy */
  e.waitUntil(net.then(()=>keep,()=>{}));
  e.respondWith(new Promise(done=>{
    let sent=false;const send=r=>{if(!sent){sent=true;clearTimeout(t);done(r||Response.error())}};
    const t=setTimeout(()=>{saved().then(r=>{if(r)send(r)},()=>{})},WAIT);
    net.then(send,()=>saved().then(send,()=>send()));
  }));
});
`;
  return{info,ink,files:{'index.html':page,'manifest.webmanifest':JSON.stringify(manifest,null,2),'sw.js':share?swText+shareSw(share):swText},
    icons:[{name:'icon-192.png',size:192},{name:'icon-512.png',size:512},{name:'apple-touch-icon.png',size:180}]};
}

/* ---------- sections: site.json can list "sections" ([{name, blurb}] or names) and give each app a "section" (a name, or a
   list of names to show it in more than one). Returns [{name, id, blurb, apps}] in the sections' order, empty sections left
   out, and apps with no known section last under "More Apps". With no sections listed it returns [] (one plain list). ---------- */
const slug=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'section';
function groupApps(sections,apps){
  const named=(sections||[]).map(s=>typeof s==='string'?{name:s}:s).filter(s=>s&&String(s.name||'').trim());
  if(!named.length)return[];
  const secsOf=a=>[].concat(a.section||[]).map(s=>String(s).trim()).filter(Boolean),known=new Set(named.map(s=>String(s.name).trim()));
  const groups=named.map(s=>{const name=String(s.name).trim();return{name,id:slug(name),blurb:s.blurb||'',apps:apps.filter(a=>secsOf(a).includes(name))}});
  const rest=apps.filter(a=>!secsOf(a).some(n=>known.has(n)));
  if(rest.length)groups.push({name:'More Apps',id:'more-apps',blurb:'',apps:rest});
  return groups.filter(g=>g.apps.length);
}

/* ---------- 1.12: categories. site.json can list "categories" ([{name, blurb, folder, accent, link}]) and give each app a
   "category" (a name, or a list). The front page then shows one tile per category, and each category gets a hub page in its
   own folder that lists its apps. Apps keep their own
   addresses. A tile with a "link" opens another site instead of a hub. Returns [{name, id, folder, blurb, accent, link, apps}]
   in the categories' order, empty hubs left out, and apps with no known category last under "More Apps". ---------- */
function catsOf(a){return[].concat(a.category||[]).map(s=>String(s).trim()).filter(Boolean)}
function groupCats(categories,apps){
  const named=(categories||[]).map(c=>typeof c==='string'?{name:c}:c).filter(c=>c&&String(c.name||'').trim());
  if(!named.length)return[];
  const known=new Set(named.map(c=>String(c.name).trim()));
  const groups=named.map(c=>{const name=String(c.name).trim();return{name,id:slug(name),folder:String(c.folder||slug(name)).trim(),blurb:c.blurb||'',accent:c.accent||'',link:c.link||'',
    apps:c.link?[]:apps.filter(a=>catsOf(a).includes(name))}});
  const rest=apps.filter(a=>!catsOf(a).some(n=>known.has(n)));
  if(rest.length)groups.push({name:'More Apps',id:'more-apps',folder:'more-apps',blurb:'',accent:'',link:'',apps:rest});
  return groups.filter(g=>g.link||g.apps.length);
}

/* ---------- DIS: the front page as a launcher (site.json "app": {name, short, version, date, changes}) ----------
   Added to the Home Screen once, it opens every app inside it. Everything here stays on the device: settings are kept
   under dis: keys, and a saves file is made and read in the browser. */
function device(app,apps){
  const play=apps.some(a=>[].concat(a.section||[],a.category||[]).some(x=>/game/i.test(String(x))));   /* a site with games talks about playing */
  const opts=apps.filter(a=>!a.link).map(a=>`<option value="${esc(a.folder)}">${esc(a.code)}: ${esc(a.name)}</option>`).join('');
  return`<section class="howto dis" id="saves" aria-label="Your Saves and Settings" tabindex="-1" hidden>
    <div class="howto-body group">
      <h2>Your Saves and Settings</h2>
      <p class="sub">These stay on this device. A Home Screen icon keeps its own saves and settings, apart from Safari’s, so do this in the place you ${play?'play':'use them'}.</p>
      <h3><label for="disStart">Start Straight In</label></h3>
      <p class="sub">Open one app as soon as ${esc(app.short)} starts from the Home Screen${play?', for example on a child’s phone':''}. Its ‹ ${esc(app.short)} button still brings you here.</p>
      <div class="row"><select id="disStart"><option value="">No, show the list of apps</option>${opts}</select></div>
      <p class="msg sub" id="disStartMsg" role="status"></p>
      <h3>Back Up My Saves</h3>
      <p class="sub">Puts every app’s saved ${apps.some(a=>/^torah/.test(a.folder))?'games and settings':'work and settings'} on this device into one file. Restore it in ${esc(app.short)} on the Home Screen, or on another phone, to carry on there. ${apps.some(a=>/^torah/.test(a.folder))?'Torah Tutor lessons aren’t included: keep their lesson files.':''}</p>
      <div class="row"><button type="button" class="btn primary" id="disBackup">Back Up My Saves</button></div>
      <p class="msg sub" id="disBackupMsg" role="status"></p>
      <h3>Restore</h3>
      <div class="row"><label class="btn pick">Choose a Saves File<input type="file" id="disFile" accept=".json,application/json"></label></div>
      <div class="row" id="disConfirm" hidden><button type="button" class="btn primary" id="disRestore">Restore</button><button type="button" class="btn" id="disCancel">Cancel</button></div>
      <p class="msg sub" id="disRestoreMsg" role="status"></p>
    </div>
  </section>`;
}
/* 1.20: ↻ in the bar of the site's own pages, only when opened from the Home Screen (a browser has its own). It fetches this page past
   the browser's copy, reloads, and says which version is open. The apps' ↻ is in core/home.js. */
const FRESH_JS=String.raw`
  (function(){
    var b=document.querySelector('#ribbon .rb-new'),on=navigator.standalone===true;try{on=on||matchMedia('(display-mode: standalone)').matches}catch(x){}
    if(!b||!on)return;b.hidden=false;
    function say(t){var e=document.getElementById('fresh-toast');if(!e){e=document.createElement('div');e.id='fresh-toast';e.setAttribute('role','status');document.body.appendChild(e)}
      setTimeout(function(){e.textContent=t},50);clearTimeout(say.t);say.t=setTimeout(function(){e.remove()},5000)}
    try{if(sessionStorage.getItem('dis:fresh')){sessionStorage.removeItem('dis:fresh');say(__SAY__)}}catch(x){}
    b.addEventListener('click',function(){
      if(navigator.onLine===false){say('You’re offline. Connect to the internet, then try again.');return}
      b.disabled=true;
      fetch(location.pathname,{cache:'reload'}).then(function(r){if(!r.ok)throw 0;try{sessionStorage.setItem('dis:fresh','1')}catch(x){}location.reload()})
        .catch(function(){b.disabled=false;say('That didn’t work. Check your connection, then try again.')});
    });
  })();`;
/* ---------- 1.23: the whole site offline (site.json "offline": true, or {"also": [{"name", "url"}]}) ----------
   Opening the front page once saves every page and app of the site on the device. An app with "offline": false is left out (it is
   only a way to websites). "also" names other sites on the same address (https://name.github.io/...) with a helper of their own,
   which the front page then saves too. cli.js writes sw.js at the site's top, with a mark made from each file's contents.
   Taken from the Chaplain Games site's offline/ folder (CHG 0.3.0). ---------- */
const OFFLINE_SW=String.raw`/* __SHORT__'s offline helper: saves the front page, the category pages, Show Me How, and the apps, so one Home Screen icon opens
   everything without a connection. Made by the site build (Manifest ${G.GEN_VERSION}): never edit it by hand.
   An app's own sw.js looks after its folder once that app has been opened online; this one covers the rest.
   Online, a page comes from the network, so it's the newest. With no answer after WAIT ms, or no connection, it comes from the saved copy.
   Requests to other sites are never touched. */
const NAME='__CACHE__',WAIT=3000,APPS=__APPS__;
/* each file, and a mark made from its contents: only files that changed are fetched again, and each download is checked against its mark */
const FILES=__FILES__;
const abs=f=>new URL(f,self.registration.scope).href,key=f=>abs(f)+'?v='+FILES[f],BY=new Map(Object.keys(FILES).map(f=>[new URL(abs(f)).pathname,f]));
const page=a=>'./'+a+'/',inApp=f=>APPS.some(a=>f.startsWith(page(a))),CORE=Object.keys(FILES).filter(f=>!inApp(f)||f.endsWith('/icon-192.png'));
const load=async(c,f)=>{
  if(await c.match(key(f)))return;
  const r=await fetch(key(f),{cache:'no-store'});if(!r.ok)throw new Error(f+': '+r.status);
  const b=await r.arrayBuffer(),h=[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
  if(!h.startsWith(FILES[f]))throw new Error(f+' is not the version listed here');
  await c.put(key(f),new Response(b,{headers:{'Content-Type':r.headers.get('Content-Type')||''}}));
};
/* four at a time; what is saved before a dropped connection is kept, so the next try carries on from there */
const save=async(list,tell)=>{
  const c=await caches.open(NAME),left=list.slice();let bad=null;
  await Promise.all([1,2,3,4].map(async()=>{while(left.length){const f=left.shift();try{await load(c,f);if(tell&&f.endsWith('/'))await tell()}catch(e){bad=bad||e}}}));
  if(bad)throw bad;
};
const state=async()=>{const c=await caches.open(NAME),ks=new Set((await c.keys()).map(r=>r.url));
  return{all:Object.keys(FILES).every(f=>ks.has(key(f))),games:APPS.length,saved:APPS.filter(a=>ks.has(key(page(a)))).length}};
/* older copies go only once every new one is here */
const tidy=async()=>{const c=await caches.open(NAME),keep=new Set(Object.keys(FILES).map(key));for(const r of await c.keys())if(!keep.has(r.url))await c.delete(r)};
self.addEventListener('install',e=>{e.waitUntil(save(CORE).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(self.clients.claim())});
/* the front page asks for everything to be saved, and hears how far it is */
let busy=null,ears=[];
const tell=async more=>{const s=await state();s.more=more;ears.forEach(p=>p.postMessage(s))};
self.addEventListener('message',e=>{
  if(!e.data||e.data.ask!=='offline'||!e.ports[0])return;
  ears.push(e.ports[0]);
  busy=busy||save(Object.keys(FILES),()=>tell(true)).then(tidy).catch(()=>{}).then(()=>tell(false)).then(()=>{busy=null;ears=[]},()=>{busy=null;ears=[]});
  e.waitUntil(busy);
});
const AWAY='<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Needs a Connection</title><style>:root{color-scheme:light dark}body{font:18px/1.5 system-ui,sans-serif;max-width:32em;margin:12vh auto;padding:0 20px}a{display:inline-block;padding:12px 0}</style><h1>Needs a Connection</h1><p>This page isn’t saved on your device. Connect to the internet, then try again.</p><a href="'+self.registration.scope+'">‹ Back to __SHORT__</a></html>';
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url),path=u.pathname.replace(/\/index\.html$/,'/'),nav=e.request.mode==='navigate';
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  if(nav&&!BY.has(path)&&BY.has(path+'/')){e.respondWith(Response.redirect(path+'/'+u.search));return}
  if(!BY.has(path)){if(nav)e.respondWith(fetch(e.request).catch(()=>new Response(AWAY,{status:503,headers:{'Content-Type':'text/html; charset=utf-8'}})));return}
  /* this version's copy, or the one before it until the new one is saved */
  const saved=()=>caches.open(NAME).then(c=>c.match(key(BY.get(path))).then(r=>r||c.match(u.origin+path,{ignoreSearch:true})));
  if(!nav||!navigator.onLine){e.respondWith(saved().then(r=>r||fetch(e.request)));return}
  e.respondWith(new Promise(done=>{
    let sent=false;const send=r=>{if(!sent&&r){sent=true;clearTimeout(t);done(r)}};
    const t=setTimeout(()=>saved().then(send,()=>{}),WAIT);
    fetch(e.request).then(r=>r.status<500?send(r):saved().then(s=>send(s||r)),()=>saved().then(s=>send(s||Response.error()),()=>send(Response.error())));
  }));
});
`;
/* the front page's part: it asks for everything to be saved, and says how far it is. It runs on the site itself (https), or with ?offline in the address for tests */
const OFFLINE_JS=String.raw`
(function(){
  var O=__CFG__,box=document.getElementById('offline'),msg=document.getElementById('offlineMsg'),num=document.getElementById('offlineNum'),btn=document.getElementById('offlineBtn');
  if(location.protocol!=='https:'&&!/[?&]offline\b/.test(location.search))return;
  var sw=navigator.serviceWorker,ua=navigator.userAgent,home=navigator.standalone===true;
  var ios=/iPad|iPhone|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1);
  function say(t,n){box.hidden=false;if(msg.textContent!==t)msg.textContent=t;num.textContent=n||''}
  if(!sw||!window.caches){say('This browser can’t save the apps for offline use.');return}
  var list=function(a){return a.length<2?a.join(''):a.slice(0,-1).join(', ')+(a.length>2?',':'')+' and '+a[a.length-1]};
  var again=' Connect to the internet and open '+O.short+' again.';
  var tail=(O.not.length?' '+list(O.not)+(O.not.length>1?' lead':' leads')+' to websites, so '+(O.not.length>1?'they need':'it needs')+' a connection.':'')
    +(ios&&!home?' This is for this browser only: a Home Screen icon keeps its own copy, so open '+O.short+' from its icon once while online.':'');
  /* one site's helper: put it in place, wait for its newest version, then ask it to save everything. each(r) hears how far it is; gives its last answer */
  function saveSite(path,each){
    var reg;
    return sw.register(path+'sw.js',{scope:path}).catch(function(e){return sw.getRegistration(path).then(function(r){if(!r)throw e;return r})})
      .then(function(r){reg=r;return r.update().catch(function(){})}).then(function(){
        var w=reg.installing||reg.waiting;if(!w)return;
        return new Promise(function(ok){var f=function(){if(w.state==='activated'||w.state==='redundant')ok(w.state==='activated')};w.addEventListener('statechange',f);f()});
      }).then(function(fresh){
        if(!reg.active)throw 0;
        return new Promise(function(ok){
          var ask=function(){var ch=new MessageChannel();ch.port1.onmessage=function(e){if(each)each(e.data);if(!e.data.more){clearInterval(t);e.data.fresh=fresh;ok(e.data)}};reg.active.postMessage({ask:'offline'},[ch.port2])};
          /* asking again keeps the helper awake through a long download, and wakes it if the browser stopped it */
          var t=setInterval(ask,20000);ask();
        });
      });
  }
  var here=new URL('./',location.href).pathname,running=false,finished=false;
  function run(){
    if(running)return;running=true;btn.hidden=true;
    if(!sw.controller)say('Saving every app for offline use. Keep this page open…');
    saveSite(here,function(r){if(r.more)say('Saving every app for offline use. Keep this page open…',' '+r.saved+' of '+r.games)}).then(function(r){
      if(!r.all){say('Not ready offline yet: '+r.saved+' of '+r.games+' apps are saved.'+again);return}
      /* an app opened before keeps a helper of its own: with a new version of the site, bring those up to date too */
      if(r.fresh&&navigator.onLine)sw.getRegistrations().then(function(l){l.forEach(function(x){var p=new URL(x.scope).pathname;if(p!==here&&p.indexOf(here)===0)x.update().catch(function(){})})});
      var first='✓ Ready offline: all '+r.games+' apps are saved on this device',got=[],missed=[];
      var line=function(now){say(first+(got.length?', and so '+(got.length>1?'are ':'is ')+list(got):'')+'.'+(missed.length?' Not saved yet: '+list(missed)+'.'+again:'')+(now?' Now saving '+now+'. Keep this page open…':tail))};
      return O.also.reduce(function(p,s){return p.then(function(){line(s.name);return saveSite(s.path).then(function(x){(x.all?got:missed).push(s.name)},function(){missed.push(s.name)})})},Promise.resolve())
        .then(function(){finished=!missed.length;line()});
    },function(){say('Not ready offline yet: the apps didn’t finish saving.'+again)}).then(function(){running=false});
  }
  /* with the phone's Data Saver on, ask before the first download */
  var thrifty=navigator.connection&&navigator.connection.saveData;
  sw.getRegistration(here).then(function(r){
    if(thrifty&&!(r&&new URL(r.scope).pathname===here)){btn.hidden=false;say('Data Saver is on, so the apps aren’t saved for offline use yet.');btn.addEventListener('click',run);return}
    run();window.addEventListener('online',function(){if(!finished)run()});
    /* ask the browser not to clear the saved copies when the device runs low on room */
    if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(function(){});
  });
})();
`;
const jsonIn=o=>JSON.stringify(o).replace(/</g,'\\u003c');
/* what the front page gets: the line under its heading, and the script. A category page and Show Me How only put the helper in place */
const OFFLINE_LINE='\n  <p id="offline" hidden><span id="offlineMsg" role="status"></span><span id="offlineNum"></span> <button type="button" class="btn" id="offlineBtn" hidden>Save Every App</button></p>';
const OFFLINE_HUB=`<script>if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('../sw.js').catch(function(){});</script>\n`;
function offlineScript(site){const o=site.offline;return`<script id="offline-js">${OFFLINE_JS.replace('__CFG__',()=>jsonIn({short:o.short,not:o.not,also:o.also}))}</script>\n`}
/* files: {"./folder/": mark}; apps: the folders to count */
function offlineSw(short,apps,files){
  const fill={__SHORT__:String(short).replace(/[^\w &-]/g,''),__CACHE__:hubKey({short})+'-offline',__APPS__:JSON.stringify(apps),__FILES__:JSON.stringify(files,null,1)};
  return OFFLINE_SW.replace(/__(?:SHORT|CACHE|APPS|FILES)__/g,k=>fill[k]);
}
const LAUNCHER_JS=String.raw`
  var ua=navigator.userAgent||'',iosD=/iPad|iPhone|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1);
  var standalone=navigator.standalone===true;try{standalone=standalone||matchMedia('(display-mode: standalone)').matches}catch(x){}
  var get=function(k){try{return localStorage.getItem(k)}catch(x){return null}},put=function(k,v){try{localStorage.setItem(k,v);return true}catch(x){return false}};
  if(standalone)try{sessionStorage.setItem('dis:in','1')}catch(x){}
  var folders=[].map.call(document.querySelectorAll('.app:not(.ext)'),function(a){return a.getAttribute('href').replace(/\/$/,'')});
  /* Start Straight In: only when opened from the Home Screen, once per launch, and never when ?stay is in the address */
  var start=get('dis:start');
  if(standalone&&start&&folders.indexOf(start)>=0&&!/[?&]stay\b/.test(location.search)){
    var once=null;try{once=sessionStorage.getItem('dis:started')}catch(x){}
    if(!once){try{sessionStorage.setItem('dis:started','1')}catch(x){}location.replace(start+'/');return}
  }
  var $=function(id){return document.getElementById(id)};
  var sel=$('disStart');if(sel){if(folders.indexOf(start)>=0)sel.value=start;
    sel.addEventListener('change',function(){var ok=sel.value?put('dis:start',sel.value):(function(){try{localStorage.removeItem('dis:start');return true}catch(x){return false}})();
      $('disStartMsg').textContent=!ok?'This browser isn’t keeping settings, so this won’t be remembered.':sel.value?'Saved. Next time DIS starts from the Home Screen, it opens '+sel.options[sel.selectedIndex].text+'.':'Saved. DIS will open on the list of apps.';
      try{sessionStorage.setItem('dis:started','1')}catch(x){}})}
  /* Back Up My Saves: every localStorage key on this site, in one file */
  var stamp=function(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
  var bk=$('disBackup');if(bk)bk.addEventListener('click',function(){
    var m=$('disBackupMsg'),saves={},n=0;
    try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);saves[k]=localStorage.getItem(k);n++}}catch(x){m.textContent='This browser isn’t letting DIS read saves, so there’s nothing to back up.';return}
    var name='dis-saves-'+stamp()+'.json',blob=new Blob([JSON.stringify({kind:'dis-saves',version:1,made:new Date().toISOString(),saves:saves},null,1)],{type:'application/json'});
    var done=function(){m.textContent='Saved '+n+' item'+(n===1?'':'s')+' as '+name+'.'+(iosD?' It’s in Files, in Downloads, unless you chose somewhere else.':'')};
    var file=null;try{file=new File([blob],name,{type:'application/json'})}catch(x){}
    if(iosD&&file&&navigator.canShare&&navigator.canShare({files:[file]})){navigator.share({files:[file],title:name}).then(function(){m.textContent='Saved '+n+' item'+(n===1?'':'s')+' in '+name+'. Choose Save to Files if you haven’t.'},function(e){if(e&&e.name==='AbortError')m.textContent='Not saved.';else download()});return}
    download();
    function download(){var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},1000);done()}
  });
  /* Restore: read the file here, check it, and ask before writing */
  var pending=null,f=$('disFile');if(f)f.addEventListener('change',function(){
    var m=$('disRestoreMsg'),file=f.files&&f.files[0];pending=null;$('disConfirm').hidden=true;if(!file)return;
    file.text().then(function(t){
      var o=null;try{o=JSON.parse(t)}catch(x){}
      var s=o&&o.kind==='dis-saves'&&o.saves&&typeof o.saves==='object'&&!Array.isArray(o.saves)?o.saves:null,clean={},n=0;
      if(s)for(var k in s)if(Object.prototype.hasOwnProperty.call(s,k)&&typeof s[k]==='string'&&k.length<=200){clean[k]=s[k];n++}
      if(!n){m.textContent='That isn’t a DIS saves file, or it’s empty. Nothing was changed.';f.value='';return}
      pending=clean;var when=new Date(o.made);
      m.textContent='This file has '+n+' saved item'+(n===1?'':'s')+(isNaN(when)?'':', made '+when.toLocaleDateString())+'. Restoring replaces saves with the same names on this device.';
      $('disConfirm').hidden=false;$('disRestore').focus();
    },function(){m.textContent='Couldn’t read that file. Nothing was changed.'});
  });
  var rs=$('disRestore');if(rs)rs.addEventListener('click',function(){
    if(!pending)return;var ok=0,bad=0;for(var k in pending){if(put(k,pending[k]))ok++;else bad++}
    pending=null;$('disConfirm').hidden=true;f.value='';
    $('disRestoreMsg').textContent='Restored '+ok+' item'+(ok===1?'':'s')+'.'+(bad?' '+bad+' didn’t fit: this browser is out of room.':'')+' Open an app to carry on.';
  });
  var cn=$('disCancel');if(cn)cn.addEventListener('click',function(){pending=null;$('disConfirm').hidden=true;f.value='';$('disRestoreMsg').textContent='Nothing was changed.'});
  /* Android: Chrome's own install prompt, as a button */
  var prompt=null;window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();prompt=e;$('installRow').hidden=standalone});
  var ib=$('installBtn');if(ib)ib.addEventListener('click',function(){if(!prompt)return;prompt.prompt();prompt.userChoice.then(function(){$('installRow').hidden=true;prompt=null},function(){})});
  window.addEventListener('appinstalled',function(){$('installRow').hidden=true});
`;
/* 1.21: Chrome updates an installed icon only when its address changes, so a logo's icon carries a mark made from what it shows */
function iconMark(site){
  const L=site.app&&site.app.logo?logoBeads(site.app.short,(site.categories||[]).map(c=>c.accent)):null;
  return L?'?i='+crc32(new TextEncoder().encode(JSON.stringify(L.beads))).toString(16):'';
}
/* DIS's manifest: one icon for the whole site, opening the front page, with every app folder inside its scope */
function siteManifest(site){
  const app=site.app,v=iconMark(site);
  return{name:app.name,short_name:app.short,start_url:'./',scope:'./',display:'standalone',background_color:'#EEF1F5',theme_color:site.accent||'#3D4FB5',
    icons:[{src:'icon-192.png'+v,sizes:'192x192',type:'image/png'},{src:'icon-512.png'+v,sizes:'512x512',type:'image/png'},{src:'apple-touch-icon.png'+v,sizes:'180x180',type:'image/png'}]};
}
/* the Show Me How page, at install/: it links DIS's manifest and icon so that adding it adds DIS */
/* 1.9.1: a site's launcher is named by its "app" entry (DIS on Web & Mobile Apps). Its keys start with its short name in lower case,
   so two launchers on one web address (both sites are on david-i-schwartz.github.io) keep their settings apart. */
function hubKey(app){return String(app.short||'dis').toLowerCase().replace(/[^a-z0-9]/g,'')||'dis'}
function launcherJs(app){
  const p=hubKey(app),s=String(app.short);
  return LAUNCHER_JS.replace(/'dis:/g,"'"+p+':').replace(/'dis-saves-'/g,"'"+p+"-saves-'").replace(/\bDIS\b/g,s.replace(/[\\']/g,''));
}
function installPage(html,site){
  const app=site.app,mark='SITE HEAD:';
  if(!html.includes(mark))throw new Error('html/install.html has lost its SITE HEAD comment');
  const head=`\n<link rel="manifest" href="../manifest.webmanifest">\n<meta name="apple-mobile-web-app-title" content="${esc(app.short)}">\n<meta name="mobile-web-app-capable" content="yes">\n<link rel="icon" href="../icon-192.png${iconMark(site)}" sizes="192x192">\n<link rel="apple-touch-icon" href="../apple-touch-icon.png${iconMark(site)}">`;
  const end=html.indexOf('-->',html.indexOf(mark))+3;
  let out=(html.slice(0,end)+head+html.slice(end)).replace("var SITE={home:'../',backup:false};","var SITE={home:'../',backup:true};");
  /* 1.21: a site with a bead logo shows it as the icon in the drawings, as on the phone itself */
  const L=app.logo?logoBeads(app.short,(site.categories||[]).map(c=>c.accent)):null;
  if(L)out=out.replace("var LOGO=null;",()=>'var LOGO='+JSON.stringify({w:L.cols,b:L.beads.map(b=>[b.x,b.y,b.colour])})+';');
  /* the page is written for DIS; another launcher gets its own name, blurb and key */
  if(app.short!=='DIS'){
    const short=esc(app.short),name=esc(app.name),js=v=>String(v).replace(/[\\<>]/g,'').replace(/'/g,"\\'");
    out=out.replace("var KEY='dis:help'","var KEY='"+hubKey(app)+":help'")
      .replace('every app and game behind one icon',esc(app.blurb||'every tool behind one icon'))
      .replace(/txt\(([^']*)'Dave’s Interesting Stuff'/g,(m,a)=>'txt('+a+"'"+js(app.name)+"'").replace(/'DIS'/g,"'"+js(app.short)+"'")
      .replace(/Dave’s Interesting Stuff/g,name).replace(/\bDIS\b/g,short);
  }
  if(site.offline){const at=out.lastIndexOf('</body>');out=out.slice(0,at)+OFFLINE_HUB+out.slice(at)}
  return out;
}

/* 1.12: Find an App, on a front page with category tiles: typing hides the tiles and lists the apps that match */
const FIND_JS=String.raw`
  var fi=document.getElementById('find'),fd=document.getElementById('found'),ft=document.getElementById('tiles'),fm=document.getElementById('foundMsg');
  if(fi&&fd&&ft){var items=[].slice.call(fd.querySelectorAll('.app'));
    var run=function(){var q=fi.value.trim().toLowerCase(),n=0;
      items.forEach(function(a){var hit=!!q&&q.split(/\s+/).every(function(w){return a.getAttribute('data-find').indexOf(w)>=0});a.hidden=!hit;if(hit)n++});
      fd.hidden=!q;ft.hidden=!!q;fm.hidden=!q;fm.textContent=!q?'':n?n+' '+(n===1?'app matches':'apps match')+'.':'No app matches that. Try fewer letters, or clear the box to see the categories.'};
    fi.addEventListener('input',run);run()}
`;
/* ---------- the front page that lists the apps ---------- */
function siteIndex(site,apps,files,hub){
  /* 1.12: with hub (one of groupCats' groups) this is that category's hub page, one folder down: links start with ../ */
  const css=files['core/core.css'],app=site.app&&site.app.name&&site.app.short?site.app:null,up=hub?'../':'';
  const cardsOf=list=>list.map(a=>`      <a class="app${a.link?' ext':''}" href="${a.link?esc(a.link):up+esc(a.folder)+'/'}" data-find="${esc((a.code+' '+a.name+' '+(a.tagline||'')).toLowerCase())}">
        <img src="${a.link?a.icon:up+esc(a.folder)+'/icon-192.png'}" alt="" width="64" height="64">
        <span><b>${esc(a.code)}: ${esc(a.name)}</b><span class="sub">${esc(a.tagline||'')}</span>${a.link?'<span class="sub away">Opens another site ↗</span>':''}</span>
      </a>`).join('\n');
  const cats=hub?[]:groupCats(site.categories,apps),list=hub?hub.apps:apps;
  const groups=hub?[]:groupApps(site.sections,list);
  const tiles=cats.length?`  <div class="find" role="search"><label for="find">Find an App</label><input type="search" id="find" placeholder="Name or code" autocomplete="off"></div>
  <p class="sub found-msg" id="foundMsg" role="status" hidden></p>
  <div class="list" id="found" hidden>
${cardsOf(apps)}
  </div>
  <nav class="tiles" id="tiles" aria-label="Categories">
${cats.map(c=>{const ext=!!c.link,n=c.apps.length;
  return`    <a class="tile" href="${esc(ext?c.link:c.folder+'/')}"${c.accent?` style="--c:${esc(c.accent)}"`:''}>
      <b>${esc(c.name)}</b>${c.blurb?`<span class="sub">${esc(c.blurb)}</span>`:''}
      <span class="n">${ext?'Opens another site ↗':`${n} ${n===1?'app':'apps'}`}</span>
    </a>`}).join('\n')}
  </nav>`:'';
  const listing=tiles||(!groups.length?`  <nav class="list" aria-label="Apps">
${cardsOf(list)}
  </nav>`:`  <nav class="jump" aria-label="Sections">
${groups.map(g=>`    <a href="#${esc(g.id)}">${esc(g.name)} <span class="n">${g.apps.length}<span class="sr"> ${g.apps.length===1?'app':'apps'}</span></span></a>`).join('\n')}
  </nav>
${groups.map(g=>`  <section class="sec" id="${esc(g.id)}" aria-labelledby="h-${esc(g.id)}">
    <h2 id="h-${esc(g.id)}">${esc(g.name)}</h2>${g.blurb?`\n    <p class="sub">${esc(g.blurb)}</p>`:''}
    <div class="list">
${cardsOf(g.apps)}
    </div>
  </section>`).join('\n')}`);
  /* the Instructions button: one place for how to open an app and put it on a Home Screen, with the visitor's device
     opened first. The steps and button pictures match what core/home.js shows inside each app. */
  const ic=p=>`<span class="ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg></span>`;
  const I={share:ic('<path d="M12 3v12M8 7l4-4 4 4"/><path d="M7 11H6v9h12v-9h-1"/>'),dots:ic('<circle cx="5.5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18.5" cy="12" r="1.3" fill="currentColor"/>'),
    plus:ic('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>'),kebab:ic('<circle cx="12" cy="5.5" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="18.5" r="1.3" fill="currentColor"/>'),
    compass:ic('<circle cx="12" cy="12" r="8.5"/><path d="M15 9l-2 4-4 2 2-4z" fill="currentColor"/>'),tabs:ic('<rect x="8" y="4" width="12" height="12" rx="2.5"/><path d="M4.5 8.5v9A2.5 2.5 0 0 0 7 20h9"/>'),info:ic('<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.5" r="1.1" fill="currentColor"/>')};
  const help=`<section class="howto" id="instructions" aria-label="Instructions" tabindex="-1" hidden>
    <div class="howto-body group">
      <h2>Instructions</h2>
      <p>Tap an app to open it. To keep them all on your phone or tablet, add this page to your Home Screen once: ${app?`it gets one icon, ${esc(app.short)}, and every app opens from it.`:'every app then opens from its icon.'}</p>
      <details class="dev" data-dev="ios">
        <summary>iPhone or iPad</summary>
        <ol>
          <li>Open this page in <b>Safari</b> or <b>Chrome</b>. If it opened inside Gmail, Facebook, Instagram or another app, tap that app’s menu (${I.dots} three dots or ${I.compass} a compass) and choose <b>Open in Safari</b>. It may say Open in Browser.</li>
          <li>Find ${I.share} <b>Share</b>, a square with an arrow pointing up. It’s in the browser’s own bar. (Share at the top of this page only sends someone a link.)
            <ul>
              <li>In the bar at the bottom? Tap it.</li>
              <li>${I.dots} Three dots to the right of the address bar instead? Tap them, then tap <b>Share</b>.</li>
              <li>${I.tabs} A Tabs button there instead? Tap the small button at the left end of the address bar, then tap <b>Share</b>.</li>
              <li>On an iPad, Share is at the top right. Tap it, then tap <b>View More</b>.</li>
              <li>Using Chrome? Share is at the right end of Chrome’s address bar.</li>
            </ul>
          </li>
          <li>Scroll down the list and tap ${I.plus} <b>Add to Home Screen</b>. Not there? Scroll to the bottom, tap <b>Edit Actions</b> and add it.</li>
          <li>If you see <b>Open as Web App</b>, make sure it is switched on.</li>
          <li>Tap <b>Add</b>.</li>
        </ol>
        <p class="sub"><a class="show" href="${up}install/">Not sure which screen you have? Show me how, with pictures</a></p>
        <p class="sub">Best done before you start: on an iPhone or iPad, the Home Screen app keeps its own copy of your work, separate from Safari’s.</p>
      </details>
      <details class="dev" data-dev="android">
        <summary>Android</summary>
        <ol>
          <li>Open this page in <b>Chrome</b>. If the link opened inside another app, tap ${I.kebab} and choose <b>Open in Chrome</b> first.</li>
          <li>Tap ${I.kebab} (top right).</li>
          <li>Tap <b>Add to Home screen</b> or <b>Install app</b>.</li>
          <li>Tap <b>Install</b> or <b>Add</b>.</li>
        </ol>
        <p class="sub">If you see an <b>Install</b> button near the top of this page, tapping it does the same.</p>
      </details>
      <details class="dev" data-dev="computer">
        <summary>Computer</summary>
        <ol>
          <li>Bookmark this page.</li>
          <li>In Chrome or Edge you can also install it as an app, from the browser’s menu.</li>
        </ol>
      </details>
      <p class="sub">Just want one app? Open it and do the same taps there: it gets its own icon, with its own saves. On a phone, each app also shows the steps the first time it opens. Everything runs on your device: pictures and work you make are never uploaded. When an app is updated, you get the new version the next time you open it online.${site.offline?` Opening the front page once online also saves the apps on this device, so they work without a connection.`:''}</p>
    </div>
  </section>`;
  /* 1.17: one bar on every page of the site: the way back, Instructions, Saves (a launcher's front page), and Credits, which
     also holds About This Version and the site's "foot" line. It stays at the top while the page
     scrolls, so nothing needs repeating at the bottom. site.json "credits" (a list of lines) adds to the lines made here. */
  const back=hub?{short:app?app.short:site.title,url:'../'}:site.parent||null,up1=!hub&&back&&back.logo?logoSvg(back.short,back.logo):'',what=app?app.short:site.title;
  const logo=app&&app.logo?logoSvg(app.short,(site.categories||[]).map(c=>c.accent)):'';
  const credits=`<section class="howto" id="credits" aria-label="Credits" tabindex="-1" hidden>
    <div class="howto-body group">
      <h2>${esc(what)} Credits</h2>
${[`${what}${app?' is '+app.name+',':' is'} made by Dave Schwartz with Claude.`].concat(site.credits||[]).map(x=>`      <p>${esc(x)}</p>`).join('\n')}${site.contact?`
      <p>Contact: <a class="show" href="${esc(site.contact.url)}">${esc(site.contact.name)}</a></p>`:''}${app&&app.version?`
      <h3>About This Version</h3>
      <p><b>${esc(app.short)} ${esc(app.version)}</b>${app.date?', '+esc(app.date):''}. ${esc(app.changes||'')}</p>`:''}${site.foot?`
      <p class="sub">${esc(site.foot)}</p>`:''}
    </div>
  </section>`;
  /* 1.18: the site's own pages use the same ribbon as the apps, with Share for this page */
  const pageUrl=site.share&&/^https:/.test(site.base||'')?site.base+(hub?hub.folder+'/':''):'',pageName=hub?hub.name:app?app.name:site.title;
  const bar=`${ribbon({kind:'site',label:what,full:true,logo:hub?'':logo,back:back&&{short:back.short,url:back.url,logo:hub?logo:up1},
    middle:`${app?`<button type="button" class="rb-new" aria-label="Get the newest version of ${esc(what)}" hidden>↻</button>`:''}<span class="rb-sp"></span>${barButton('instructions','Instructions')}${app&&!hub?barButton('saves','Saves'):''}${barButton('credits','Credits')}`,
    share:pageUrl?{short:hub?hub.name:what,url:pageUrl,title:hub?`${hub.name} on ${what}`:pageName,text:hub?hub.blurb:site.tagline,note:hub?'This sends a link to this page and the apps on it.':'This sends a link to this page and everything on it.'}:null})}
<noscript><style>.howto[hidden]{display:block!important}.sitebar button{display:none!important}</style></noscript>`;
  return`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="${esc(site.accent)}">
<title>${hub?esc(hub.name)+' · ':''}${esc(app?app.name:site.title)}</title>${app?`
<link rel="manifest" href="${up}manifest.webmanifest">
<meta name="apple-mobile-web-app-title" content="${esc(app.short)}">
<meta name="mobile-web-app-capable" content="yes">`:''}
<link rel="icon" href="${up}icon-192.png${iconMark(site)}" sizes="192x192">
<link rel="icon" href="${up}icon-512.png${iconMark(site)}" sizes="512x512">
<link rel="apple-touch-icon" href="${up}apple-touch-icon.png${iconMark(site)}">
<style>
${css.trim()}
:root{--accent:${site.accent};--accent-ink:${inkFor(site.accent)}}
.list{display:grid;gap:12px;max-width:760px;margin:0 auto;padding:0 16px}
.app{display:grid;grid-template-columns:64px minmax(0,1fr);gap:14px;align-items:center;padding:14px;border:1px solid var(--line);border-radius:16px;background:var(--panel);color:var(--ink);text-decoration:none;min-height:44px}
.app img{border-radius:14px}.app b{display:block;font-size:17px;margin-bottom:2px}
.app .away{display:block;margin-top:4px;font-size:13px}
.app:hover,.app:focus-visible{border-color:var(--accent)}
.app:focus-visible,.jump a:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.jump{display:flex;flex-wrap:wrap;gap:8px;max-width:760px;margin:6px auto 4px;padding:0 16px}
.jump a{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 14px;border:1px solid var(--line);border-radius:999px;background:var(--chip);color:var(--ink);text-decoration:none;font-size:15px}
.jump a:hover{border-color:var(--accent)}
.jump .n{display:inline-block;min-width:22px;padding:0 6px;border-radius:999px;background:var(--panel);color:var(--muted);font-size:13px;line-height:22px;text-align:center}
.sec{max-width:760px;margin:22px auto 0;padding:0}
.sec>h2,.sec>.sub{padding:0 16px}.sec>.sub{margin:-4px 0 10px}
.sec>h2{margin-bottom:6px}
.ic{display:inline-flex;vertical-align:-5px;width:22px;height:22px;margin:0 2px}.ic svg{width:100%;height:100%}
.howto{max-width:760px;margin:10px auto 4px;padding:0 16px}
.dev>summary::-webkit-details-marker{display:none}
.howto{scroll-margin-top:62px}.howto:focus{outline:none}
${RIBBON_CSS}
${SITE_BAR_CSS}
.howto-body{margin-top:10px}.howto-body>h2:first-child{margin-top:0}
.dev{border:1px solid var(--line);border-radius:12px;margin:8px 0;background:var(--bg)}
.dev>summary{display:flex;align-items:center;gap:8px;min-height:44px;padding:0 14px;font-weight:650;cursor:pointer;list-style:none}
.dev>summary::before{content:"";width:7px;height:7px;border:solid currentColor;border-width:0 2px 2px 0;transform:rotate(-45deg);margin-right:4px;flex:none}
.dev[open]>summary::before{transform:rotate(45deg)}
.dev .this{font-weight:400;font-size:13px;color:var(--muted);margin-left:auto}
.dev ol{margin:0;padding:0 14px 4px 36px}.dev li{margin:6px 0}.dev>.sub{padding:0 14px 12px}
#credits .show{display:inline-flex;align-items:center;min-height:44px;font-weight:650;color:var(--ink)}.dev li ul{margin:4px 0 0;padding-left:18px}.dev .show{display:inline-flex;align-items:center;min-height:44px;font-weight:650;color:var(--ink)}.dev>.sub:has(.show){padding-bottom:0}
.howto summary:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.dis h3{margin:16px 0 4px}.dis select{min-height:44px;max-width:100%;font:inherit;padding:6px 10px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--ink)}
.dis .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}.dis .btn{display:inline-flex;align-items:center}
.dis .pick input{font-size:16px}.dis .msg{min-height:1.5em;margin:4px 0}.inst{max-width:760px;margin:6px auto;padding:0 16px}
header{max-width:760px}body{padding-bottom:28px}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px;max-width:760px;margin:10px auto 0;padding:0 16px}
.tile{display:flex;flex-direction:column;gap:4px;min-height:44px;padding:14px 14px 12px 16px;border:1px solid var(--line);border-left:6px solid var(--c,var(--accent));border-radius:16px;background:var(--panel);color:var(--ink);text-decoration:none}
.tile b{font-size:18px}.tile .n{margin-top:auto;padding-top:6px;font-size:13px;color:var(--muted)}
.tile:hover,.tile:focus-visible{border-color:var(--c,var(--accent))}.tile:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.find{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;max-width:760px;margin:14px auto 4px;padding:0 16px}
.find label{font-weight:650}.find input{flex:1;min-width:0;min-height:44px;font:inherit;font-size:16px;padding:6px 12px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--ink)}
.find input:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
#found{margin-top:10px}.found-msg{max-width:760px;margin:8px auto 0;padding:0 16px}
.app[hidden]{display:none}
#fresh-toast{position:fixed;left:50%;transform:translateX(-50%);top:calc(62px + env(safe-area-inset-top,0px));z-index:60;background:var(--ink);color:var(--panel);padding:10px 16px;border-radius:12px;font-size:15px;max-width:90vw}#fresh-toast:empty{display:none}${site.offline&&!hub?'\n#offline{margin-top:8px;font-weight:600}#offline .btn{display:block;margin-top:8px}#offline [hidden]{display:none}':''}
</style>
</head>
<body>
${bar}
${help}
${app&&!hub?device(app,apps)+'\n':''}${credits}
<header>
  <h1>${esc(hub?hub.name:app?app.name:site.title)}</h1>
  <p>${esc(hub?hub.blurb:site.tagline)}</p>${site.offline&&!hub?OFFLINE_LINE:''}
</header>
<main>${app&&!hub?`
  <p class="inst" id="installRow" hidden><button type="button" class="btn primary" id="installBtn">Install ${esc(app.short)}</button></p>`:''}
${listing}
</main>
<script>
(function(){${app&&!hub?launcherJs(app):''}${cats.length?FIND_JS:''}
  /* open the steps for this device */
  var u=navigator.userAgent,ios=/iPad|iPhone|iPod/.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1);
  var d=document.querySelector('.dev[data-dev="'+(ios?'ios':/Android/.test(u)?'android':'computer')+'"]');
  if(d){d.open=true;d.querySelector('summary').insertAdjacentHTML('beforeend','<span class="this">This device</span>')}
  /* the bar: Instructions, Saves and Credits open under it, one at a time; #instructions, #saves and #credits in the address open them too */
  var bs=[].slice.call(document.querySelectorAll('.sitebar button[aria-controls]'));
  function show(id,go){bs.forEach(function(b){var k=b.getAttribute('aria-controls'),on=k===id,s=document.getElementById(k);b.setAttribute('aria-expanded',on);s.hidden=!on;
    if(on&&go){s.focus({preventScroll:true});s.scrollIntoView()}})}
  bs.forEach(function(b){b.addEventListener('click',function(){show(b.getAttribute('aria-expanded')==='true'?'':b.getAttribute('aria-controls'),true)})});
  function hash(){var k=location.hash.slice(1);if(bs.some(function(b){return b.getAttribute('aria-controls')===k}))show(k,true)}
  window.addEventListener('hashchange',hash);hash();
  /* 1.20.1: fit the bar to the screen, whatever the phone's font and text size: tighter, then smaller, then without the logo; 1.21.1: then with ‹ alone; 1.22: then icons alone */
  var row=document.querySelector('#ribbon .rb-row');
  function fit(){row.classList.remove('fit1','fit2','fit3','fit4','fit5');for(var i=1;i<6&&row.lastElementChild&&[].some.call(row.children,function(e){var r=e.getBoundingClientRect();return r.width&&(r.right>document.documentElement.clientWidth-3||r.left<0)});i++)row.classList.add('fit'+i)}
${app?FRESH_JS.replace(/'dis:/g,"'"+hubKey(app)+':').replace('__SAY__',()=>JSON.stringify(`${app.short} is up to date${app.version?': version '+app.version:''}.`).replace(/</g,'\\u003c')):''}
  fit();window.addEventListener('resize',fit);window.addEventListener('load',fit);
${ribbonJs(files)}
})();
</script>
${site.offline?(hub?OFFLINE_HUB:offlineScript(site)):''}</body>
</html>
`;
}

const SITE_ICONS=[{name:'icon-192.png',size:192},{name:'icon-512.png',size:512},{name:'apple-touch-icon.png',size:180}];
const api={offlineSw,iconPixels,siteIconPixels,logoSvg,SITE_ICONS,siteManifest,installPage,hubKey,pngFrom,zip,crc32,webFolder,siteIndex,groupApps,groupCats,catsOf,infoOf,inkFor,HOME_JS_NAME,RIBBON_JS_NAME};
root.AppWeb=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
