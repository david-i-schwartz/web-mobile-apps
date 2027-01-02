/* Manifest (called HTML App Generator until 1.10.2): turns an app spec into one self-contained HTML file built on the core that FIG and BIG share.
   Runs in a browser (the generator page) and in Node (cli.js). No outside code.
   generate(spec, files, regions) -> {html, spec, notes}   files: the core files by name (core/*.js, core/core.css, html/*.html)
   readApp(html) -> {spec, regions} | {error}              reads an app this generator made, so it can be upgraded
   brief(spec) -> text                                     the build brief to hand to Claude or another AI with the app */
(function(root){
'use strict';
/* the shared rooms relay (tools/relay/), on Dave's own Cloudflare account. If it is empty, rooms work between tabs only */
const ROOMS_RELAY='wss://manifest-rooms.david-i-schwartz.workers.dev';
const GEN_VERSION='1.28.3',GEN_DATE='2 Jan 2027',CORE_VERSION='1.10.1',GAME_CORE_VERSION='0.10.2';   /* 1.8: games (spec kind "game") get their own core; 1.9: game core 0.3 (button bar, swipes, live buttons, Music); 1.9.1: a site's launcher is named and keyed by its "app" entry; 1.10: core 1.7 and game core 0.4, the DIS slot and the About section; 1.10.1: a site app's "shareTarget" (Android's Share sheet), sites only  1.10.2: renamed Manifest (was HTML App Generator); apps unchanged apart from the name in their stamps and Credits.  1.10.3: game core 0.4.1: top/right/bottom/left beside every inset (Safari on iOS 14.4 and earlier ignores inset), the full-screen canvas rule only for the game's own canvas #c, and a solid waiting look for buttons (Kit requests 4, 1 and 2).  1.10.4: core 1.7.1, from ARL round 1: a damaged app file (a spec that isn't an app's, or a section marker missing, doubled or out of order) is refused with a plain message instead of being half read, on the page and in cli.js; opening a project changes nothing until every part, picture included, has been read; the form keeps colour names with commas and board ids; the app's name can't end its script comment; sliders 44 px tall; the page's downloads are off while the form can't make an app; build.js remakes the example TIG.  1.11: Home Screen icons spell up to six letters (the whole code, so MNFST and TURKEY show in full); the page makes, opens, upgrades and saves games too (a Game choice); the page's code is MNFST (keys mnfst:, moved from gen:); game core 0.4.2: a switched-off button looks switched off, and P or Escape typed in a text box no longer pauses (Kit requests 5 and 8); the test brief describes an app with no grid from its spec.  1.11.1: core 1.7.2: a section's ? no longer sits inside its <summary> (a button inside a button, ARL round 1 F4 and A11Y G01): it comes right after the </summary>, shown at the end of the heading's row while the section is open; an app's own panels written the old way are moved the same way when the app is made or upgraded.  1.12: a site can sort its apps into categories (site.json "categories" and each app's "category"): the front page shows a tile per category, with Find an App, and each category gets a hub page; apps keep their addresses. Core 1.7.3: HOME_HUB.back, where an app’s ‹ button goes (its first category’s page); HOME_HUB.url stays the launcher.  1.13: game core 0.5: game controllers (standard mapping): the left stick or D-pad is the thumbstick, A, B, X, Y and the shoulders are the game’s buttons in order, Start pauses, and the D-pad and A work the menus; How to Play says so. The page’s About tells how Manifest grew out of Dave’s fuse bead app.  1.13.1: a web folder’s offline helper (sw.js) waits at most 3 seconds for the app’s own page on a very weak signal, then opens the saved copy and lets the download finish in the background; other requests are handled as before, and other sites are never touched. Apps themselves are unchanged.  1.14: game core 0.6 (Kit request 16): a seeded clock for tests. __gamecore.seed(n) makes rand(), rnd() and Math.random repeat, __gamecore.step(frames, dt) runs the game at a fixed timestep, and __gamecore.hash() hashes GAME.state() (a new hook) or the canvas; play is unchanged until a test calls them.  1.15: the keeper add-on 1.0 (core/keeper.js, Kit request 14, house rules K1 to K4): a game with "keeper" in its spec gets KEEPER, a store kept where one player chooses (one phone, or a Google Sheet in their own account through a script the game shows), locked with a family key that travels only in the invite link; taken from The Family Grapevine 0.1.  1.15.1: a site's build gives an app with no tab icon of its own (FIG, BIG, Seventh and other apps the generator didn't make) its Home Screen icon as the tab icon, so browsers stop asking for a missing /favicon.ico. Apps made by the generator already had one and are unchanged.  1.16: a site can list an app that lives on another site (Kit request 27: a site.json entry with "link", "code" and "name" and no "file"): it shows on its category pages and in Find an App, says it opens another site, and gets no folder here; and a site can name the site it belongs to (Kit request 28: "parent" with "short" and "url"), which puts a ‹ link at the top of its front page. Sites only: the core is unchanged.  1.23: a site can save itself for offline use: site.json "offline" writes sw.js at the site's top, and one visit to the front page saves every page and app. Sites only: the core is unchanged.  1.24: Kit requests 21 to 25 and 30. Game core 0.8: saveFile for games (core/save.js, shared with the picture core, 1.8.1); while a phone's keyboard is open the play area, the top bar and the menus stay above it (view.keyboard says how tall it is); hud.wide, a top bar the width of the screen. A spec's "description" is written into the page's head. A field cut to its longest length says so. A site's offline helpers also clear copies saved under an app's earlier codes ("oldCodes"). Core: addSettings skips the keys __proto__, constructor and prototype (Kit request 20).  1.25: picture instructions (core/pics.js and core/pics.css, Kit request 33): How to Play and ? help shown as pictures, on one screen, as cards, or as rows, with the text under In Words. An app or game that uses PICS in its own sections carries the part; the grid, picture and project parts’ own ? help uses it too. Core 1.9, game core 0.9. 1.26: the rooms add-on (core/rooms.js, Kit request 7): "rooms" in a game's spec, with one shared relay (tools/relay/). 1.27: presets (Kit request 13), the setups a new app or game starts from. The core is unchanged. 1.27.1: the One Device starter says it is blank and what comes next, and on a phone the page scrolls past the preview. 1.28: the app’s logo sits to the left of its title (appLogo, .logo-h), and a title that wraps stays clear of it. Core 1.10, game core 0.10. 1.28.3: game core 0.10.2: no zooming while playing (Kit request 39); rooms add-on 1.0.1: messages are spaced out, so a host that reconnects isn’t cut off (Kit request 36). */
/* 1.27 (Kit request 13): presets, the setups a new app or game can start from. Each is only a spec that switches parts on or off, so
   every preset is the same core. "when" is the line on the page that says when to pick it. */
const PLAY={tagline:'A short game that runs in a browser.',story:'',accent:'#2F6F3E',changes:['First version.']};
const TURNS={...PLAY,story:'Take turns adding 1, 2, or 3. Whoever reaches 21 wins.',controls:{stick:false,buttons:[]}};
const PRESETS=[
  {id:'one',group:'Games',label:'One Device',when:'No networking. For one player, or passing one device around.',
    spec:{kind:'game',code:'GAME',name:'New Game',...PLAY,controls:{stick:true,buttons:[{id:'J',label:'JUMP'}]}}},
  {id:'live',group:'Games',label:'Live, on Everyone\u2019s Own Device',when:'Players join with a room code, in the same place or far apart, and play at the same time. Each device needs internet.',
    spec:{kind:'game',code:'LIVE',name:'New Live Game',...TURNS,rooms:true}},
  {id:'days',group:'Games',label:'Over Days or Weeks',when:'For families in different homes, a turn at a time. Moves are kept on one device or in one player\u2019s Google Sheet.',
    spec:{kind:'game',code:'DAYS',name:'New Family Game',...TURNS,keeper:true}},
  {id:'picture',group:'Apps',label:'Picture App',when:'Turns a picture into a pattern on a grid, with colours, editing, progress, and export.',
    spec:{code:'NEW',name:'New Image Generator',tagline:'Turn a picture into a pattern you can build. Everything stays in this browser.',
      unit:{one:'cell',many:'cells'},shape:'circle',accent:'#0E7C7B',boards:[],changes:['First version.']}},
  {id:'plain',group:'Apps',label:'Plain App',when:'No pictures and no game: the look, saving, help, and About, ready for your own tools.',
    spec:{code:'APP',name:'New App',tagline:'A small app that runs in a browser. Everything stays on this device.',accent:'#0E7C7B',
      features:{board:false,picture:false,edit:false,progress:false,project:false,export:false},changes:['First version.']}}];
const preset=id=>{const p=PRESETS.find(x=>x.id===id);return p?JSON.parse(JSON.stringify(p.spec)):null};
const MODULES=['base','home','board','picture','edit','progress','project','export'];
const FEATURES=['board','picture','edit','progress','project','export'];
const NEEDS_BOARD=['picture','edit','progress','export'];
const SHAPES=['bead','circle','square','rounded','stud'];
/* text from the spec written into a script comment (1.10.4; ARL round 1, ChatGPT D3): one line, with the two characters that
   could end the comment, end the script or start an HTML comment ("*" followed by "/", and "<") made harmless, so a name
   that tries to break out stays inert text */
const inComment=t=>String(t).replace(/[\r\n\u2028\u2029]+/g,' ').replace(/\*\//g,'* /').replace(/</g,'\u2039');
const MARK={
  css:['/* ==== APP CSS START ==== */','/* ==== APP CSS END ==== */'],
  stage:['<!-- ==== APP STAGE START ==== -->','<!-- ==== APP STAGE END ==== -->'],
  panels:['<!-- ==== APP PANELS START ==== -->','<!-- ==== APP PANELS END ==== -->'],
  code:['/* ==== APP CODE START ==== */','/* ==== APP CODE END ==== */']};

/* ---------- small helpers ---------- */
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const str=(v,max,d='')=>{const s=typeof v==='string'?v.replace(/\s+/g,' ').trim().slice(0,max):'';return s||d};
/* 1.24 (Kit request 25): the same, but a field cut to its longest length, or a list cut to its longest count, says so in the notes */
const fielder=notes=>({
  str:(what,v,max,d='')=>{const s=str(v,Infinity),t=str(v,max,d);
    if(s.length>max)notes.push(`${what} is longer than ${max} characters, so it is cut short. It now ends \u201c\u2026${t.slice(-24)}\u201d.`);return t},
  most:(what,a,n)=>{const l=Array.isArray(a)?a:[];if(l.length>n)notes.push(`Only the first ${n} ${what} are kept, out of ${l.length}.`);return l.slice(0,n)},
  code:(v,d)=>{const c=typeof v==='string'?v.toUpperCase().replace(/[^A-Z0-9]/g,''):'';
    if(c.length>6)notes.push(`The short name can have at most 6 letters or digits, so it is cut to ${c.slice(0,6)}.`);
    if(c.length<2){if(v)notes.push('The short name needs 2 to 6 letters or digits, so '+d+' is used.');return d}
    return c.slice(0,6)}});
const int=(v,a,b,d)=>{const n=Math.round(Number(v));return Number.isFinite(n)?clamp(n,a,b):d};
const isHex=h=>typeof h==='string'&&/^#[0-9a-f]{6}$/i.test(h.trim());
const slug=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,30);
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const today=()=>{const d=new Date();return d.getDate()+' '+MONTHS[d.getMonth()]+' '+d.getFullYear()};
const rgbOf=h=>{const n=parseInt(h.slice(1),16);return[(n>>16)&255,(n>>8)&255,n&255]};
const hexOf=c=>'#'+c.map(v=>clamp(Math.round(v),0,255).toString(16).padStart(2,'0')).join('').toUpperCase();
const lum=h=>{const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};const[r,g,b]=rgbOf(h);return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b)};
const contrast=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)};
/* text on an accent-coloured button: white, or a very dark shade of the accent, whichever reads better */
const inkFor=h=>{const dark=hexOf(rgbOf(h).map(v=>v*0.16));return contrast(h,'#FFFFFF')>=contrast(h,dark)?'#FFFFFF':dark};
const lighten=(h,t)=>hexOf(rgbOf(h).map(v=>v+(255-v)*t));

/* ---------- the spec: every field checked and given a default, so any spec (hand-made, old or from a form) works ---------- */
const DESC_MAX=590;   /* a Claude page's claude:search text must be under 600 characters */
function tidySpec(s){
  if(!s||typeof s!=='object')s={};
  const notes=[],o={},{str,most,code}=fielder(notes);
  o.code=code(s.code,'APP');
  o.name=str('The name',s.name,60,'Image Generator');
  o.tagline=str('The tagline',s.tagline,240,'Turn a picture into a pattern you can build. Everything stays in this browser.');
  o.description=str('The description',s.description,DESC_MAX);
  o.version=typeof s.version==='string'&&/^\d{1,3}(\.\d{1,3}){0,2}$/.test(s.version.trim())?s.version.trim():'1.0';
  o.date=str('The date',s.date,30,today());
  const U=s.unit&&typeof s.unit==='object'?s.unit:{};
  const one=str('The unit\u2019s name',U.one,24,'cell').toLowerCase();o.unit={one,many:str('The unit\u2019s plural',U.many,24,one+'s').toLowerCase()};
  o.shape=SHAPES.includes(s.shape)?s.shape:'circle';
  o.pitch=clamp(Number(s.pitch)||0,0,200);
  o.accent=isHex(s.accent)?s.accent.trim().toUpperCase():'#0E7C7B';
  o.accentDark=isHex(s.accentDark)?s.accentDark.trim().toUpperCase():'';
  const F=s.features&&typeof s.features==='object'?s.features:{};
  o.features={};for(const f of FEATURES)o.features[f]=F[f]===undefined?true:!!F[f];
  if(!o.features.board)for(const f of NEEDS_BOARD)if(o.features[f]){o.features[f]=false;notes.push(`${f[0].toUpperCase()+f.slice(1)} needs the grid, so it is off.`)}
  const G=s.grid&&typeof s.grid==='object'?s.grid:{};
  const maxW=int(G.maxW,4,400,160),minW=int(G.minW,1,maxW,4);
  o.grid={minW,maxW,defW:int(G.defW,minW,maxW,Math.min(48,maxW)),defH:int(G.defH,minW,maxW,Math.min(48,maxW)),maxCells:int(G.maxCells,100,90000,40000)};
  o.boards=[];const ids=new Set();
  for(const b of most('boards',s.boards,12)){
    if(!b||typeof b!=='object')continue;const w=int(b.w,1,maxW,0),h=int(b.h,1,maxW,0);if(!w||!h)continue;
    let id=slug(b.id||b.name||(w+'x'+h))||'board';while(ids.has(id))id+='-2';ids.add(id);
    o.boards.push({id,name:str('A board\u2019s name',b.name,40,`${w} × ${h}`),w,h});
  }
  o.palette=[];const names=new Set();
  for(const c of most('colours',s.palette,256)){
    if(!c||!isHex(c.hex))continue;let name=str('A colour\u2019s name',c.name,40,c.hex.toUpperCase()),k=2;
    while(names.has(name.toLowerCase()))name=str('A repeated colour\u2019s name',c.name,36,'Colour')+' '+(k++);names.add(name.toLowerCase());
    const e={name,hex:c.hex.trim().toUpperCase()};const code=str('A colour\u2019s code',c.code,16);if(code)e.code=code;o.palette.push(e);
  }
  if(o.palette.length<2){if(Array.isArray(s.palette)&&s.palette.length)notes.push('A palette needs at least two colours, so the basic palette is used.');o.palette=BASIC.map(c=>({...c}))}
  const pal=new Set(o.palette.map(c=>c.name));
  o.sets=[];for(const t of most('colour sets',s.sets,12)){if(!t||typeof t!=='object')continue;
    const colours=[...new Set((Array.isArray(t.colours)?t.colours:[]).filter(n=>pal.has(n)))];if(colours.length>=2)o.sets.push({name:str('A colour set\u2019s name',t.name,30,'Set'),colours})}
  o.learn=[];for(const t of most('Learn the Ideas topics',s.learn,20)){if(!t||typeof t!=='object')continue;
    const links=most('links in a topic',(Array.isArray(t.links)?t.links:[]).filter(l=>l&&typeof l.url==='string'&&/^https?:\/\/[^\s"<>]+$/i.test(l.url.trim())),6)
      .map(l=>{const e={title:str('A link\u2019s title',l.title,80,l.url.trim()),url:l.url.trim()};const src=str('A link\u2019s source',l.source,60);if(src)e.source=src;return e});
    if(links.length)o.learn.push({topic:str('A topic',t.topic,40,'Read more'),links})}
  o.changes=most('version notes',(Array.isArray(s.changes)?s.changes:[]).map(c=>str('A version note',c,300)).filter(Boolean),40);
  if(!o.changes.length)o.changes=['First version, made with Manifest '+GEN_VERSION+'.'];
  o.credits=most('credits',(Array.isArray(s.credits)?s.credits:[]).map(c=>str('A credit',c,300)).filter(Boolean),20);
  o.homeUrl=typeof s.homeUrl==='string'&&/^https:\/\/[^\s"<>]+$/i.test(s.homeUrl.trim())?s.homeUrl.trim():'';
  if(s.homeUrl&&!o.homeUrl)notes.push('The web address must start with https://, so it is left out.');
  o.oldCodes=[...new Set((Array.isArray(s.oldCodes)?s.oldCodes:[]).map(c=>String(c).toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6)).filter(c=>c.length>=2&&c!==o.code))].slice(0,8);
  o.key=o.code.toLowerCase()+':';o.oldKeys=o.oldCodes.map(c=>c.toLowerCase()+':');
  o.ext='.'+o.code.toLowerCase()+'.json';
  o.core=CORE_VERSION;o.generator=GEN_VERSION;
  return{spec:o,notes};
}
/* a starting palette of 16 everyday colours (picked for this generator, not taken from any maker's chart) */
const BASIC=[['White','#FFFFFF'],['Light grey','#C8CCD2'],['Dark grey','#5E636B'],['Black','#15171B'],['Red','#D7262E'],['Orange','#F07D1A'],
  ['Yellow','#F6CF2A'],['Lime','#9BCB3C'],['Green','#2E9A4B'],['Teal','#138C8C'],['Light blue','#6CB8E6'],['Blue','#2457B8'],
  ['Purple','#6E3FA3'],['Pink','#EE8CB4'],['Tan','#D9B98C'],['Brown','#7A4A2A']].map(([name,hex])=>({name,hex}));

/* 1.24 (Kit request 23): the spec's description, for search engines and for Claude pages, right after the title */
const descTags=spec=>spec.description?`\n<meta name="claude:search" content="${esc(spec.description)}">\n<meta name="description" content="${esc(spec.description)}">`:'';

/* ---------- templates: {{name}} is escaped text, {{{name}}} is markup, <!--if:flag-->…<!--/if:flag--> keeps or drops a block ---------- */
function tpl(src,vars,flags){
  let s=src,prev;
  do{prev=s;s=s.replace(/<!--if:(!?)(\w+)-->([\s\S]*?)<!--\/if:\1\2-->/g,(m,neg,f,body)=>(!!flags[f])!==!!neg?body:'')}while(s!==prev);
  return s.replace(/\{\{\{(\w+)\}\}\}|\{\{(\w+)\}\}/g,(m,raw,e)=>raw?(vars[raw]==null?'':String(vars[raw])):esc(vars[e]==null?'':vars[e]));
}
/* panels.html holds several parts, each after <!--part:name--> */
function parts(src){const o={};src.split(/<!--part:(\w+)-->\n?/).forEach((t,i,a)=>{if(i%2)o[t]=a[i+1]});return o}

const STARTER_CODE=code=>`
/* ${code}'s own code. Everything between the APP CODE markers is kept when the generator upgrades the core.
   It runs once, before start-up, so read settings (st) inside functions and hooks, not at the top level.
   Hooks (all optional):
     APP.describe = (x, y, c) => ({name, where})   the readout for a tapped cell (c is a palette number, -1 if empty)
     APP.cellSvg = cell => 'svg markup'            how one cell is drawn; cell.cx, cell.cy is its centre, 1 is one cell wide
     APP.cellPaint = (g, cell, u) => {}            the same for Save picture, on a canvas with u pixels per cell
     APP.lists.push({id, label, ext, make})        more lists under Export; make() returns the text
     APP.onPattern = p => {}                       change the pattern after every rebuild (p.W, p.H, p.c = palette numbers)
     APP.onSync, APP.onRefresh, APP.onStart        keep your controls in step, after each redraw, once at start-up
     APP.projectOut = () => data, APP.projectIn = data => {}   your own data in project files (tidy what you read)
   Your own settings: addSettings({mine:{on:false}}) here, then <input type="checkbox" data-k="mine.on"> in APP PANELS.
   Your own sections fold up like the core's (house rule 10): in APP PANELS write each one as
     <details class="group" id="mySec" data-ui="mySec" open><summary><h2>Title</h2></summary><button type="button" class="q fq"
       aria-expanded="false" aria-controls="t-mine" aria-label="Help: title">?</button> … </details>
   (the ? goes just after </summary>, never inside it: a button can't sit inside the summary, which is a button itself)
   with its own data-ui name (letters and digits), so the app remembers whether it's open. Leave out "open" for a
   reference section that should start closed. Before showing something in a section that may be folded, call reveal(el).
   Help is shown as pictures (1.25): each of your ? boxes gets a few small pictures, and its words
   fold up under them. The build brief shows how, and core/pics.js in the kit lists the pieces.
   Helpers: $, esc, clamp, plural, units, txt, say, reveal, store (keys start with KEY), saveFile, csv, watch, rebuild, sync, refresh. */
`;

/* core 1.7.2 (ARL round 1 F4, A11Y G01): a ? button inside a <summary> is a button inside a button, which screen readers
   and keyboards can't use properly. qOut moves every ? out of its <summary> to just after the </summary>, with the class fq
   (core.css shows it at the end of the heading's row). It is applied to the core's own sections and to an app's own panels,
   so a panel written the old way is fixed when the app is made or upgraded. Running it twice changes nothing. */
function qOut(html){
  return html.replace(/<summary\b([^>]*)>([\s\S]*?)<\/summary>/g,(m,attrs,inner)=>{const qs=[];
    inner=inner.replace(/[ \t]*<button\b[^>]*\bclass="q(?:\s[^"]*)?"[^>]*>[\s\S]*?<\/button>/g,b=>{qs.push(b.trim().replace(/\bclass="q(\s[^"]*)?"/,(c,more)=>'class="q fq'+(more&&!/\bfq\b/.test(more)?more:'')+'"'));return''});
    return '<summary'+attrs+'>'+inner.replace(/\s+(<\/h[2-4]>)/g,'$1')+'</summary>'+qs.join('')})}

/* 1.25: does the app's own work use the picture part (core/pics.js)? */
const usesPics=R=>/\bPICS\b|\bGAME\.pics\b/.test([R.code,R.panels,R.stage].filter(t=>typeof t==='string').join('\n'));

/* ---------- 1.28: the app's logo, beside its title: the same picture as its Home Screen icon and its thumbnail on a site (web.js,
   iconPixels), as a small SVG inside the file, so a downloaded copy has it too. FONT is the 5 x 7 letter shape drawn for this kit ---------- */
const FONT={A:'01110100011000111111100011000110001',B:'11110100011000111110100011000111110',C:'01110100011000010000100001000101110',D:'11110100011000110001100011000111110',
  E:'11111100001000011110100001000011111',F:'11111100001000011110100001000010000',G:'01110100011000010111100011000101111',H:'10001100011000111111100011000110001',
  I:'01110001000010000100001000010001110',J:'00111000100001000010000101001001100',K:'10001100101010011000101001001010001',L:'10000100001000010000100001000011111',
  M:'10001110111010110101100011000110001',N:'10001100011100110101100111000110001',O:'01110100011000110001100011000101110',P:'11110100011000111110100001000010000',
  Q:'01110100011000110001101011001001101',R:'11110100011000111110101001001010001',S:'01111100001000001110000010000111110',T:'11111001000010000100001000010000100',
  U:'10001100011000110001100011000101110',V:'10001100011000110001100010101000100',W:'10001100011000110101101011010101010',X:'10001100010101000100010101000110001',
  Y:'10001100010101000100001000010000100',Z:'11111000010001000100010001000011111','0':'01110100011001110101110011000101110','1':'00100011000010000100001000010001110',
  '2':'01110100010000100010001000100011111','3':'11111000100010000010000011000101110','4':'00010001100101010010111110001000010','5':'11111100001111000001000011000101110',
  '6':'00110010001000011110100011000101110','7':'11111000010001000100010000100001000','8':'01110100011000101110100011000101110','9':'01110100011000101111000010001001100'};
function appLogo(code,accent){
  const chars=String(code).toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6).split('').filter(c=>FONT[c]),n=v=>+v.toFixed(2);let d='',cell=1;
  if(chars.length){const cols=chars.length*6-1;cell=Math.min(96*0.74/cols,96*0.56/7);const ox=(96-cols*cell)/2,oy=(96-7*cell)/2;
    chars.forEach((ch,i)=>{for(let r=0;r<7;r++)for(let c=0;c<5;c++)if(FONT[ch][r*5+c]==='1')d+='M'+n(ox+(i*6+c+0.5)*cell)+' '+n(oy+(r+0.5)*cell)+'h0'})}
  return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" rx="20" fill="${accent}"/><g fill="none" stroke-linecap="round"><defs><path id="b" d="${d}"/></defs><use href="#b" stroke="${inkFor(accent)}" stroke-width="${n(0.94*cell)}"/><use href="#b" stroke="${accent}" stroke-width="${n(0.3*cell)}"/></g></svg>`;
}
const logoCss=spec=>`:root{--logo:url("data:image/svg+xml,${encodeURIComponent(appLogo(spec.code,spec.accent)).replace(/'/g,'%27')}")}`;

/* the same for an app this kit didn't make (node cli.js logo CODE #accent): paste it into the app's own CSS, and put class="logo-h" on its title */
const logoFor=(code,accent)=>`/* logo beside the title, from Manifest ${GEN_VERSION} */
${logoCss({code,accent})}
.logo-h{--ls:56px;box-sizing:border-box;min-height:var(--ls);padding:6px 0 6px calc(var(--ls) + 12px);padding-block:max(0px,calc((var(--ls) - 1lh)/2));background:var(--logo) 0 50%/var(--ls) var(--ls) no-repeat;text-align:left;overflow-wrap:break-word}`;

/* ---------- the app ---------- */
function generate(specIn,files,regions){
  if(specIn&&specIn.kind==='game')return generateGame(specIn,files,regions);
  const {spec,notes}=tidySpec(specIn),F=spec.features,R=regions||{};
  const need=n=>{if(typeof files[n]!=='string')throw new Error('The generator is missing its file '+n+'.');return files[n]};
  const flags={...F,boards:spec.boards.length>0,manyBoards:spec.boards.length>1};
  const One=spec.unit.one[0].toUpperCase()+spec.unit.one.slice(1);
  const vars={one:spec.unit.one,many:spec.unit.many,One,code:spec.code,name:spec.name,minW:spec.grid.minW,maxW:spec.grid.maxW,
    allColours:spec.palette.length,exts:[spec.ext,...spec.oldCodes.map(c=>'.'+c.toLowerCase()+'.json')].join(','),
    boardSeg:spec.boards.length>3?' four':'',
    boardButtons:spec.boards.map(b=>`<button type="button" data-k="size.board" data-v="${esc(b.id)}">${esc(b.name)}</button>`).join(''),
    setButtons:spec.sets.map((t,i)=>`<button type="button" class="btn sm" data-pset="${i}">${esc(t.name)}</button>`).join('')};
  vars.size=tpl(need('html/size.html'),vars,flags);
  const P=parts(need('html/panels.html')),part=n=>tpl(P[n],vars,flags);
  /* the app's own regions: kept as they are (only a closing tag that would end the block early is made safe) */
  const region=(k,text)=>{const[a,b]=MARK[k];let t=typeof text==='string'?text:'';
    t=k==='code'?t.replace(/<\/script/gi,'<\\/script').replace(/<!--/g,'<\\!--'):k==='css'?t.replace(/<\/style/gi,'<\\/style'):t;
    return a+(t.startsWith('\n')?'':'\n')+t+(t.endsWith('\n')?'':'\n')+b};
  const hasRegions=R&&typeof R.code==='string';
  const code=hasRegions?R.code:STARTER_CODE(spec.code);
  const panels=qOut(hasRegions?(R.panels||''):(F.board?'':part('starterPanel')));
  const accentDark=spec.accentDark||lighten(spec.accent,0.35);
  const theme=`:root{--accent:${spec.accent};--accent-ink:${inkFor(spec.accent)}}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--accent:${accentDark};--accent-ink:${inkFor(accentDark)}}}
:root[data-theme="dark"]{--accent:${accentDark};--accent-ink:${inkFor(accentDark)}}`;
  const icon=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${spec.accent}"/><text x="32" y="${spec.code.length>3?39:42}" font-family="system-ui,sans-serif" font-size="${spec.code.length>3?18:24}" font-weight="800" text-anchor="middle" fill="${inkFor(spec.accent)}">${esc(spec.code.slice(0,4))}</text></svg>`;
  /* 1.25: the picture part goes into an app that uses PICS in its own sections, and into one with core sections that have picture help */
  const pics=F.board||F.project||usesPics(R);
  const js=MODULES.filter(m=>m==='base'||m==='home'||F[m]).map(m=>need('core/'+m+'.js').trim()+(m==='base'?'\n\n'+need('core/save.js').trim():'')+(m==='home'&&pics?'\n\n'+need('core/pics.js').trim():'')).join('\n\n')+(F.board||F.project?'\n\n'+need('core/pics-help.js').trim():'');
  const json=JSON.stringify(spec,null,1).replace(/</g,'\\u003c');
  const controls=[
    F.project?'':part('saveWarn'),
    F.picture?tpl(need('html/picture.html'),vars,flags):F.board?part('sizeGroup'):'',
    '    '+region('panels',panels),
    F.progress?part('progress'):'',F.project?part('project'):'',F.export?part('export'):'',part('info')].filter(Boolean).join('');
  const html=`<!DOCTYPE html>
<html lang="en" class="nojs">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="${spec.accent}">
<meta name="generator" content="Manifest ${GEN_VERSION}">
<title>${esc(spec.code+': '+spec.name)}</title>${descTags(spec)}
<script>document.documentElement.classList.remove('nojs')/* scripts run, so the app shows instead of the preview note */</script>
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(icon)}">
<script type="application/json" id="app-spec">
${json}
</script>
<style>
/* ==== CORE CSS: made by Manifest ${GEN_VERSION} (core ${CORE_VERSION}). Upgrade it with the generator rather than editing it here. ==== */
${need('core/core.css').trim()}${pics?'\n'+need('core/pics.css').trim():''}
/* ---- ${spec.code}'s accent colours (from the spec) and its logo ---- */
${theme}
${logoCss(spec)}
${region('css',hasRegions?R.css:'')}
</style>
</head>
<body>
<div class="nojs-note" id="nojsNote"><p><b>This is only a preview, so ${esc(spec.code)} can’t run here.</b></p><p>${spec.homeUrl?`To use it, open this link in Safari or Chrome: <a href="${esc(spec.homeUrl)}">${esc(spec.homeUrl)}</a>`:'To use it, open this file in a web browser on a computer, such as Chrome, Edge, Safari or Firefox.'}</p></div>
<header>
  <div class="hub-top" data-hub="back-icon"></div>
  <h1 id="appTitle" class="logo-h">${esc(spec.code+': '+spec.name)}</h1>
  <p id="appTag">${esc(spec.tagline)}</p>
</header>
<main class="wrap${F.board?'':' solo'}">
${F.board?tpl(need('html/stage.html'),{...vars,appStage:'    '+region('stage',hasRegions?R.stage:'')},flags):''}  <div class="controls${F.board?'':' solo'}">
${controls}  </div>
</main>
<p class="foot">${esc(spec.code)} ${esc(spec.version)}, made with Manifest ${GEN_VERSION}. One file, no server: everything stays in this browser.</p>
<div id="sr" class="sr" aria-live="polite"></div>
<script>
/* ${inComment(spec.code+': '+spec.name+' '+spec.version)}. Made with Manifest ${GEN_VERSION} (core ${CORE_VERSION}).
   The core parts below are shared by every app the generator makes; the app's own code is between the APP CODE markers. */
(()=>{
'use strict';
const HAS=${JSON.stringify(F)};
${js}

${region('code',code)}

start();
})();
</script>
</body>
</html>
`;
  return{html,spec,notes};
}

/* ---------- games: a spec with "kind": "game" gets the game core (core/game.js, core/game.css) instead of the picture core ----------
   Game core 0.2 (kit 1.8): upright and sideways layouts, room for the DIS launcher's buttons, Turn Your Phone, and a question
   before DIS's Back or Refresh would end a run. Game core 0.4 (kit 1.10): those buttons live in the game's own screens (menu,
   pause, end screens, Turn Your Phone; never while playing), and On Your Phone, This Version and Credits sit inside About.
   Taken from what Turkey Gets Away, Pablo vs. Oakley and Miko Finds Hazel share. The same four APP regions are kept on upgrade:
   APP CSS (styles), APP STAGE (the game's own parts in the top bar), APP PANELS (its own elements over the game) and APP CODE. */
const CSSV=/^(#[0-9a-f]{3,8}|rgba?\(\s*[\d.]+%?\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?\s*(,\s*[\d.]+\s*)?\))$/i;
const cssv=(v,d)=>{const t=typeof v==='string'?v.trim():'';return CSSV.test(t)?t:d};
const LOOK_KEYS=['bg','panel','ink','muted','accent','btn','btnInk','line','pad','padInk','padLine'];
const LOOK_DEF=a=>({
  light:{bg:'#87B8E0',panel:'#FFFFFF',ink:'#1D2430',muted:'#5B6470',accent:a,btn:'#1D2430',btnInk:'#FFFFFF',line:'rgba(29,36,48,.2)',pad:'rgba(255,255,255,.93)',padInk:'#1D2430',padLine:'rgba(29,36,48,.45)'},
  dark:{bg:'#0B1635',panel:'#1D2229',ink:'#E8EBEF',muted:'#B4BCC6',accent:lighten(a,0.35),btn:'#E8EBEF',btnInk:'#1D2229',line:'rgba(232,235,239,.24)',pad:'rgba(29,34,41,.93)',padInk:'#E8EBEF',padLine:'rgba(232,235,239,.45)'}});
function tidyGameSpec(s){
  if(!s||typeof s!=='object')s={};
  const notes=[],o={kind:'game'},{str,most,code}=fielder(notes);
  o.code=code(s.code,'GAME');
  o.name=str('The name',s.name,60,'Game');
  o.tagline=str('The tagline',s.tagline,240,'A short game that runs in a browser.');
  o.description=str('The description',s.description,DESC_MAX);
  o.version=typeof s.version==='string'&&/^\d{1,3}(\.\d{1,3}){0,2}$/.test(s.version.trim())?s.version.trim():'0.1';
  o.date=str('The date',s.date,30,today());
  o.accent=isHex(s.accent)?s.accent.trim().toUpperCase():'#2F6F3E';
  o.story=str('The story',s.story,400,'');
  o.canvasLabel=str('The play area\u2019s name',s.canvasLabel,200,o.name);
  o.playLabel=str('The Play button\u2019s word',s.playLabel,20,'Play');
  /* game core 0.2: which way it plays, and the room under the play area for thumbs in each layout */
  o.orientation=['both','upright','sideways'].includes(s.orientation)?s.orientation:'both';
  const LY=s.layout&&typeof s.layout==='object'?s.layout:{},px=(v,d)=>Number.isFinite(+v)&&+v>=0&&+v<=400?Math.round(+v):d;
  o.layout={deck:px(LY.deck,150),float:px(LY.float,30),keys:px(LY.keys,36)};
  const L=s.look&&typeof s.look==='object'?s.look:{},D=LOOK_DEF(o.accent);
  o.look={};for(const m of['light','dark']){const src=L[m]&&typeof L[m]==='object'?L[m]:{};o.look[m]={};for(const k of LOOK_KEYS)o.look[m][k]=cssv(src[k],D[m][k])}
  const C=s.controls&&typeof s.controls==='object'?s.controls:{},ids=new Set();
  o.controls={stick:C.stick!==false,buttons:[],pad:null,swipe:null,start:'stick'};
  for(const b of most('round buttons',C.buttons,3)){
    if(!b||typeof b!=='object')continue;const id=String(b.id||'').toUpperCase().replace(/[^A-Z]/g,'').slice(0,1);
    if(!id||id==='P'||ids.has(id)){notes.push('A button needs its own one-letter id (not P, which is Pause), so one was left out.');continue}ids.add(id);
    o.controls.buttons.push({id,label:str('A round button\u2019s word',b.label,10,id),bg:cssv(b.bg,'rgba(255,255,255,.85)'),ink:cssv(b.ink,'#1D2430')});
  }
  /* game core 0.3: a bar of buttons (rows of cells, each {id, label, w, bg, ink, aria}) beside the thumbstick, swipes on the game, and a Music button */
  const PD=C.pad&&typeof C.pad==='object'&&Array.isArray(C.pad.rows)?C.pad.rows:null;
  if(PD){const pids=new Set(),rows=[];let n=0;
    for(const row of most('rows of bar buttons',PD,3)){if(!Array.isArray(row))continue;const cells=[];
      for(const c of most('buttons in a row',row,4)){if(!c||typeof c!=='object')continue;
        if(n>=8){notes.push('The bar has room for 8 buttons, so one was left out.');continue}
        const id=String(c.id||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
        if(!id||id==='P'||pids.has(id)){notes.push('A pad button needs its own id of up to six letters or digits (not P, which is Pause), so one was left out.');continue}
        pids.add(id);n++;
        cells.push({id,label:str('A bar button\u2019s word',c.label,10,id),w:Math.min(4,Math.max(1,Math.round(+c.w)||1)),bg:c.bg?cssv(c.bg,''):'',ink:c.ink?cssv(c.ink,''):'',aria:str('A bar button\u2019s spoken name',c.aria,60,'')})}
      if(cells.length)rows.push(cells)}
    if(rows.length)o.controls.pad={rows}}
  if(C.swipe){const W0=C.swipe&&typeof C.swipe==='object'?C.swipe:{},nm=(v,lo,hi,d)=>Number.isFinite(+v)&&+v>=lo&&+v<=hi?Math.round(+v):d;
    o.controls.swipe={min:nm(W0.min,10,80,22),tap:nm(W0.tap,100,800,350)}}
  /* the choice a player starts with when the game has both; with only a bar of buttons, that is the bar */
  o.controls.start=o.controls.pad?(!o.controls.stick&&!o.controls.buttons.length?'pad':C.start==='stick'?'stick':'pad'):'stick';
  o.music=s.music===true;
  const P=s.hud&&typeof s.hud==='object'&&s.hud.progress&&typeof s.hud.progress==='object'?s.hud.progress:null;
  /* 1.24 (Kit request 24): wide: the top bar runs the width of the screen, and the game's own parts in it get the room */
  o.hud={wide:!!s.hud&&s.hud.wide===true,progress:P?{label:str('The progress bar\u2019s label',P.label,40,''),aria:str('The progress bar\u2019s spoken name',P.aria,80,'Progress')}:null};
  o.make=null;const M=s.make&&typeof s.make==='object'?s.make:null;
  if(M){const tools=most('Make Your Own Game links',(Array.isArray(M.tools)?M.tools:[]).filter(t=>t&&typeof t.url==='string'&&/^https:\/\/[^\s"<>]+$/i.test(t.url.trim())),12)
      .map(t=>({name:str('A Make Your Own Game link\u2019s name',t.name,40,t.url.trim()),url:t.url.trim(),text:str('A Make Your Own Game link\u2019s text',t.text,200,'')}));
    if(tools.length)o.make={intro:str('The Make Your Own Game introduction',M.intro,300,''),tools,note:str('The Make Your Own Game note',M.note,200,'')}}
  o.changes=most('version notes',(Array.isArray(s.changes)?s.changes:[]).map(c=>str('A version note',c,800)).filter(Boolean),40);
  if(!o.changes.length)o.changes=['Version '+o.version+', '+o.date+'. The first version, made with Manifest '+GEN_VERSION+'.'];
  o.credits=most('credits',(Array.isArray(s.credits)?s.credits:[]).map(c=>str('A credit',c,400)).filter(Boolean),20);
  o.license=str('The license',s.license,40,'GPL-3.0');
  o.homeUrl=typeof s.homeUrl==='string'&&/^https:\/\/[^\s"<>]+$/i.test(s.homeUrl.trim())?s.homeUrl.trim():'';
  if(s.homeUrl&&!o.homeUrl)notes.push('The web address must start with https://, so it is left out.');
  o.oldCodes=[...new Set((Array.isArray(s.oldCodes)?s.oldCodes:[]).map(c=>String(c).toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6)).filter(c=>c.length>=2&&c!==o.code))].slice(0,8);
  o.key=o.code.toLowerCase()+':';o.oldKeys=o.oldCodes.map(c=>c.toLowerCase()+':');
  /* 1.15: the keeper add-on (core/keeper.js, Kit request 14): "keeper": true, or {"app": the name its store answers to, "tab": the Sheet's tab} */
  const K=s.keeper;
  if(K===true||(K&&typeof K==='object')){const ka=K===true?'':String(K.app||'').toLowerCase().replace(/[^a-z0-9]/g,''),kt=K===true?'':String(K.tab||'').replace(/[^A-Za-z0-9 ]/g,'').trim();
    o.keeper={app:ka.length>=2?ka.slice(0,12):o.code.toLowerCase(),tab:kt?kt.slice(0,30):o.code}}
  else if(K)notes.push('keeper must be true or {app, tab}, so it is left out.');
  /* the rooms add-on (core/rooms.js, Kit request 7): "rooms": true, or {"max": most players, "relay": another relay's address} */
  const RM=s.rooms;
  if(RM===true||(RM&&typeof RM==='object')){
    const u=RM===true||!RM.relay?ROOMS_RELAY:String(RM.relay).trim().replace(/\/+$/,''),ok=/^wss:\/\/[a-z0-9.-]+(:\d+)?$/i.test(u)||/^ws:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(u);
    if(u&&!ok)notes.push('The rooms relay must be a wss:// address, so it is left out.');
    o.rooms={max:Math.max(1,Math.min(32,Math.floor(+(RM===true?0:RM.max))||12)),relay:u&&ok?u:''}}
  else if(RM)notes.push('rooms must be true or {max, relay}, so it is left out.');
  o.core=GAME_CORE_VERSION;o.generator=GEN_VERSION;
  return{spec:o,notes};
}
const GAME_TOP=code=>`
/* ${code}'s own code. Everything between the APP CODE markers is kept when the generator upgrades the core.
   Set the GAME hooks (listed at the top of the game core): start, update, draw, inPlay, and any of layout, key, button,
   stick, how, menuNotes, sections, panel, onPause, onResume, toMenu, clearInput.
   Helpers: $, esc, clamp, rnd, hash, say, store (keys start with KEY), A.tone, A.noise, setProg, showPanel, stickRun,
   saveFile(name, blob, messageElement) to save a file, and W, H, DPR, hudB, safeT, safeB, safeL, safeR, touchUI, dark, reduce. */
`;
const GAME_STARTER=code=>GAME_TOP(code)+`const g=cv.getContext('2d');
let state='menu',x=0;
GAME.start=()=>{state='play';x=0;showPanel(null);say('Go!')};
GAME.inPlay=()=>state==='play';
GAME.toMenu=()=>{state='menu'};
GAME.update=dt=>{if(state==='play')x=(x+120*dt)%Math.max(1,W)};
GAME.draw=()=>{g.setTransform(DPR,0,0,DPR,0,0);g.fillStyle=dark?'#0b1635':'#87b8e0';g.fillRect(0,0,W,H);
  g.fillStyle='#fde047';g.fillRect(x,H/2-20,40,40);
  if(state==='play'){g.fillStyle=dark?'#fff':'#0b1635';g.textAlign='center';g.textBaseline='middle';g.font='700 17px system-ui,sans-serif';
    g.fillText('This is a blank starter, not a game yet.',W/2,H/2-84,W-24);g.fillText('To go back: Pause, then Menu.',W/2,H/2-58,W-24)}};
/* the starter's own notes, here and in draw: take them out once this is a real game */
GAME.menuNotes=()=>'<p class="muted">A blank starter, not a game yet: Play only slides a square. To make it your game, give this file and Manifest’s build brief to any AI, and say what you want.</p>';
/* How to Play in pictures: short captions, a whole sentence in alt, and draw with the game's own art (k has ready-made pieces: core/pics.js) */
GAME.pics=()=>[{cap:'Press Play.',alt:'Press Play and watch the square slide across the screen.',
  draw:(c,w,h,k)=>{c.fillStyle='#87b8e0';c.fillRect(0,0,w,h);c.fillStyle='#fde047';c.fillRect(18,36,34,34);k.path(62,53,90,53,124,53)}}];
GAME.how=()=>'<p>Your game’s instructions go here, in words. They fold up under the pictures.</p>';
`;
function generateGame(specIn,files,regions){
  const {spec,notes}=tidyGameSpec(specIn),R=regions||{},pics=typeof R.code!=='string'||usesPics(R);
  const need=n=>{if(typeof files[n]!=='string')throw new Error('The generator is missing its file '+n+'.');return files[n]};
  const region=(k,text)=>{const[a,b]=MARK[k];let t=typeof text==='string'?text:'';
    t=k==='code'?t.replace(/<\/script/gi,'<\\/script').replace(/<!--/g,'<\\!--'):k==='css'?t.replace(/<\/style/gi,'<\\/style'):t;
    return a+(t.startsWith('\n')?'':'\n')+t+(t.endsWith('\n')?'':'\n')+b};
  const hasRegions=R&&typeof R.code==='string';
  /* 1.27: a new game with an add-on starts as a small working example of it. A game with code of its own keeps it, so say if the two don't match */
  const start=hasRegions?null:spec.rooms?'core/start-live.js':spec.keeper?'core/start-days.js':null;
  if(hasRegions)for(const [k,n,w] of[['rooms','ROOMS','live rooms'],['keeper','KEEPER','the family store']]){
    if(!spec[k]&&new RegExp('\\b'+n+'\\.').test(R.code)&&!new RegExp('\\b(const|let|var)\\s+'+n+'\\b').test(R.code))notes.push(`This game\u2019s own code uses ${w} (${n}), which is off, so the game won\u2019t start. Turn it back on under Playing Together, or take it out of the code.`);
    if(spec[k]&&!R.code.includes(n))notes.push(`The add-on for ${w} is in, but this game\u2019s own code doesn\u2019t use it yet. The build brief tells an AI how to.`)}
  const vars=m=>LOOK_KEYS.map(k=>'--'+k+':'+spec.look[m][k]).join(';');
  const theme=`:root{${vars('light')}}\n@media (prefers-color-scheme:dark){:root{${vars('dark')}}}`;
  const B=spec.controls.buttons;
  const btnCss=B.map(b=>`#b${b.id}{background:${b.bg};color:${b.ink}}`).join('\n')
    +(spec.controls.pad?'\n'+spec.controls.pad.rows.flat().map(c=>(c.bg||c.ink)?`#p${c.id}{${c.bg?'background:'+c.bg+';':''}${c.ink?'color:'+c.ink:''}}`:'').filter(Boolean).join('\n'):'');
  const icon=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${spec.accent}"/><text x="32" y="${spec.code.length>3?39:42}" font-family="system-ui,sans-serif" font-size="${spec.code.length>3?18:24}" font-weight="800" text-anchor="middle" fill="${inkFor(spec.accent)}">${esc(spec.code.slice(0,4))}</text></svg>`;
  const json=JSON.stringify(spec,null,1).replace(/</g,'\\u003c');
  const P=spec.hud.progress;
  const prog=P?`  <div id="prog">
    <p id="progLbl">${esc(P.label)}</p>
    <div id="bar" role="progressbar" aria-label="${esc(P.aria)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div id="fill"></div></div>
  </div>`:'  <div class="grow"></div>';
  /* buttons are written right to left in the spec: the first is the big one in the corner. On the page they go in reverse,
     so the tab order and the reading order run left to right. */
  const btns=B.map((b,i)=>`  <button id="b${b.id}" class="tb tb${i+1}" type="button" tabindex="-1" data-b="${b.id}"><span>${esc(b.label)}</span></button>`).reverse().join('\n');
  const html=`<!DOCTYPE html>
<html lang="en" class="nojs">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="${spec.accent}">
<meta name="generator" content="Manifest ${GEN_VERSION}">
<title>${esc(spec.name)}</title>${descTags(spec)}
<script>document.documentElement.classList.remove('nojs')/* scripts run, so the game shows instead of the preview note */</script>
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(icon)}">
<script type="application/json" id="app-spec">
${json}
</script>
<style>
/* ==== CORE CSS: made by Manifest ${GEN_VERSION} (game core ${GAME_CORE_VERSION}). Upgrade it with the generator rather than editing it here. ==== */
${need('core/game.css').trim()}${pics?'\n'+need('core/pics.css').trim():''}
/* ---- ${spec.code}'s colours and buttons (from the spec) and its logo ---- */
${theme}
${logoCss(spec)}
${btnCss}${spec.hud.wide?'\n#hud{max-width:none}\n#hud .grow{flex:0 0 0}':''}
${region('css',hasRegions?R.css:start?need('core/start.css').trim():'')}
</style>
</head>
<body>
<div class="nojs-note" id="nojsNote"><p><b>This is only a preview, so ${esc(spec.name)} can’t run here.</b></p><p>${spec.homeUrl?`To play it, open this link in Safari or Chrome: <a href="${esc(spec.homeUrl)}">${esc(spec.homeUrl)}</a>`:'To play it, open this file in a web browser on a computer, such as Chrome, Edge, Safari or Firefox.'}</p></div>
<canvas id="c" role="img" aria-label="${esc(spec.canvasLabel)}"></canvas>

<div id="hud" class="hide">
  <button class="ib" id="bP" type="button" aria-label="Pause"><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><rect x="4" y="3" width="5" height="16" rx="1.5" fill="currentColor"/><rect x="13" y="3" width="5" height="16" rx="1.5" fill="currentColor"/></svg></button>
${prog}
  ${region('stage',hasRegions?R.stage:'')}
</div>

<div id="touch" class="hide${B.length>2?' n3':''}" aria-hidden="true">
${spec.controls.stick?'  <div id="joyZone" class="idle"><div id="joyBase" class="joy"></div><div id="joyKnob" class="joy"></div></div>\n':''}${btns}
</div>
${spec.controls.pad?`<div id="pad" class="hide" role="group" aria-label="Game buttons">
${spec.controls.pad.rows.map(r=>'  <div class="prow">'+r.map(c=>`<button id="p${c.id}" class="pb" type="button" data-p="${c.id}"${c.aria?` aria-label="${esc(c.aria)}"`:''}${c.w>1?` style="flex-grow:${c.w}"`:''}><span>${esc(c.label)}</span></button>`).join('')+'</div>').join('\n')}
</div>
`:''}<div id="safe"></div>
${spec.orientation==='both'?'':`<div id="turn" hidden role="alert"><svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><rect x="${spec.orientation==='upright'?20:8}" y="${spec.orientation==='upright'?8:20}" width="${spec.orientation==='upright'?24:48}" height="${spec.orientation==='upright'?48:24}" rx="5" fill="none" stroke="currentColor" stroke-width="3"/></svg><p>Turn your phone ${spec.orientation==='upright'?'upright':'sideways'} to play.</p><div class="hubrow words" data-hub="back" data-hub-class="b"></div></div>`}
${region('panels',hasRegions?R.panels:'')}
<div id="overlay"><div class="panel" id="panel" tabindex="-1"></div></div>
<div hidden><div id="homeHow"></div></div>
<p id="live" class="sr" aria-live="polite"></p>
<noscript><p style="position:fixed;inset:0;top:0;right:0;bottom:0;left:0;display:grid;place-items:center;padding:24px;text-align:center">This game needs JavaScript. Open it in a web browser.</p></noscript>
<script>
/* ${inComment(spec.code+': '+spec.name+' '+spec.version)}. Made with Manifest ${GEN_VERSION} (game core ${GAME_CORE_VERSION}).
   The core parts below are shared by every game the generator makes; the game's own code is between the APP CODE markers. */
(()=>{
'use strict';
${need('core/home.js').trim()}

${need('core/save.js').trim()}

${need('core/game.js').trim()}
${spec.keeper?'\n'+need('core/keeper.js').trim()+'\n':''}${spec.rooms?'\n'+need('core/rooms.js').trim()+'\n':''}${pics?'\n'+need('core/pics.js').trim()+'\n':''}
${region('code',hasRegions?R.code:start?GAME_TOP(spec.code)+need('core/start-21.js').trim()+'\n\n'+need(start).trim():GAME_STARTER(spec.code))}

boot();
})();
</script>
</body>
</html>
`;
  return{html,spec,notes};
}

/* ---------- reading an app back, to upgrade it ---------- */
function between(html,[a,b]){const i=html.indexOf(a);if(i<0)return null;const j=html.indexOf(b,i+a.length);if(j<0)return null;
  let t=html.slice(i+a.length,j);if(t.startsWith('\n'))t=t.slice(1);if(t.endsWith('\n'))t=t.slice(0,-1);return t}
/* 1.10.4 (ARL round 1, F1 and F2): a damaged file is refused with a plain message instead of being half read.
   - The spec must be a set of settings with the app's short name (code): every version since 1.0 writes one. Anything else
     (null, a list, a number, a string, {}) is damage, not an app.
   - Each section's two markers must each be there once, start before end, with no other section's marker inside. A section
     with neither marker is damage too, with one exception that is how the generator has always made files: since 1.0 an app
     without the grid (features.board false) has no APP STAGE. Games (1.8 on) always have all four.
   The result says what kind of problem it was in "why": "file", "none" (no spec: not made here), "spec" or "sections". */
const NAMES={css:'APP CSS',stage:'APP STAGE',panels:'APP PANELS',code:'APP CODE'},MARKS=Object.values(MARK).flat();
const count=(h,s)=>{let n=0;for(let i=h.indexOf(s);i>=0;i=h.indexOf(s,i+s.length))n++;return n};
function readApp(html){
  if(typeof html!=='string')return{error:'That file could not be read.',why:'file'};
  const m=html.match(/<script type="application\/json" id="app-spec">([\s\S]*?)<\/script>/);
  if(!m)return{error:'That file wasn’t made by Manifest (or by HTML App Generator, its old name), so there is no spec in it to read.',why:'none'};
  let spec;try{spec=JSON.parse(m[1])}catch(e){return{error:'The spec in that file is damaged, so it can’t be read.',why:'spec'}}
  if(!spec||typeof spec!=='object'||Array.isArray(spec)||typeof spec.code!=='string'||!spec.code.trim())
    return{error:'The spec in that file is damaged: it isn’t a set of settings with the app’s short name (code), so it can’t be read.',why:'spec'};
  const damaged=(k,what)=>({error:`The ${NAMES[k]} section of that file is damaged: ${what}. Nothing was made from it, so none of the app’s own code is lost. Put the marker back, or use an older copy of the file, and try again.`,why:'sections',section:k});
  const regions={},noGrid=spec.kind!=='game'&&!!spec.features&&typeof spec.features==='object'&&spec.features.board===false;
  for(const k of['code','css','stage','panels']){
    const[a,b]=MARK[k],na=count(html,a),nb=count(html,b);
    if(!na&&!nb){
      if(k==='code')return{error:'That file has a spec but no APP CODE markers, so its own code can’t be found.',why:'sections',section:k};
      if(k==='stage'&&noGrid){regions[k]='';continue}
      return damaged(k,'both of its markers are missing');
    }
    if(na!==1||nb!==1)return damaged(k,!na?'its start marker is missing':!nb?'its end marker is missing':'one of its markers is there more than once');
    if(html.indexOf(b)<html.indexOf(a))return damaged(k,'its end marker comes before its start');
    const t=between(html,MARK[k]);
    if(MARKS.some(x=>t.includes(x)))return damaged(k,'another section’s marker is inside it');
    regions[k]=k==='code'?t.replace(/<\\\/script/gi,'</script').replace(/<\\!--/g,'<!--'):k==='css'?t.replace(/<\\\/style/gi,'</style'):t;
  }
  return{spec,regions,core:typeof spec.core==='string'&&spec.core?spec.core:'?'};
}

/* ---------- the house rules, shared by both briefs (and by HOUSE-RULES.md in the kit) ---------- */
const RULES=spec=>[
  'One file, no server, no network calls, no outside code, fonts or pictures. It must run by itself in any modern browser, with no AI or account needed.',
  'Don\u2019t use other apps\u2019 code, assets or colour lists unless they are explicitly offered free, and credit them.',
  `Everything stays in the browser. Use store.get and store.set with keys starting with KEY ("${spec.key}"). Storage is best effort, and the app already warns when the browser isn\u2019t keeping work.`,
  'Save files with saveFile(name, blob, messageElement): it uses the host\u2019s download prompt where there is one (as inside Claude) and an ordinary download everywhere else.',
  'Phone first: works at 380 px wide, touch targets at least 44 px, nothing that needs hover. Light and dark mode both work.',
  'Plain words in the interface. Every control has a label. Changes are announced with say().'+(spec.features.board?' The keyboard works on the grid.':''),
  /* 1.11: an app without project files is told about saved settings, not files it doesn't have */
  spec.features.project?`Project files (${spec.ext}) keep opening after changes: new fields get defaults, and everything read from a file or from storage is tidied.`:'Saved settings keep working after changes: new settings get defaults, and everything read from storage is tidied.',
  'Each version updates the app-spec block: version, date, a line in "changes", any credits, and "learn" links for new ideas.',
  'Phones and tablets open the app from its web address (the spec\u2019s homeUrl), not from a file. Keep the Home Screen helper (homeHint) and the preview note working.',
  'Test before publishing: phone and desktop sizes, light and dark mode, no console errors. An independent review by a different AI is welcome.'];

/* ---------- the build brief: what to tell an AI (Claude, ChatGPT, Gemini, Qwen or any other) when it adds the app's own features ---------- */
function brief(specIn){
  if(specIn&&specIn.kind==='game')return briefGame(specIn);
  const {spec}=tidySpec(specIn),F=spec.features,on=FEATURES.filter(f=>F[f]);
  return`I'm building ${spec.code}: ${spec.name} (version ${spec.version}), a single-file HTML app made with Manifest ${GEN_VERSION} (core ${CORE_VERSION}). The file is attached. You may be any AI assistant: nothing here depends on a particular one. It is a sister app of FIG (Fusebead Image Generator) and BIG (Brick Image Generator) and shares their core.

What I want next:
[Describe the feature or change here.]

How the file is laid out:
- The app spec (name, version, colours, sizes, words for a cell, learn links, changes, credits) is the JSON block with id "app-spec" at the top. The page reads it at start-up.
- The core parts it uses: ${on.join(', ')||'base only'}. They are shared by every app the generator makes. Don't edit them in this file. If a core change is needed, write it up separately so it can go into the generator for all the apps.
- The app's own work goes only between the markers: ${F.board?'APP CSS (styles), APP STAGE (under the grid), APP PANELS (panels in the side column) and APP CODE (script)':'APP CSS (styles), APP PANELS (the app\u2019s own sections) and APP CODE (script); an app without the grid has no APP STAGE'}. The generator keeps these when it upgrades the core.
- The hooks and helpers are listed in the comment at the top of APP CODE.
- Every section with a heading folds up (house rule 10). Write each of the app's own sections in APP PANELS as a fold-out, like the core's: <details class="group" data-ui="mySec" open><summary><h2>Title</h2></summary><button type="button" class="q fq" aria-expanded="false" aria-controls="t-mine" aria-label="Help: title">?</button> … </details>. A ? goes just after </summary>, never inside it (a button inside the summary, itself a button, can't be used with a keyboard or screen reader); the core shows it at the end of the heading. Give each one its own data-ui name (letters and digits) so the app remembers whether it is open, keep its id if code uses it, and leave out "open" only for reference sections that should start closed. Before the app shows something by itself in a section that may be folded (a message, an error, a section it unhides), call reveal(element) to open it.
- Help is shown as pictures, with the words folded up under them. For each ? box, call PICS.help('its-id', [{cap, alt, show}]) once in APP CODE: cap is two to five words, alt is the whole instruction as a sentence (for screen readers), and show is a list of steps drawn with the app's own pieces, with an arrow between them (a step that is a list sits side by side), such as [[PICS.field('milk'), PICS.btn('Add')], PICS.list('milk')]. The pieces: text, field, btn, soft, chip, tap, gone, list, stack, key, say, color, slide, toggle, page, cells, and icon(name). The box keeps its text, which moves under In Words. For a picture on a canvas use draw(c, w, h, k) instead of show. The generator adds the picture part when APP CODE uses it.

House rules (the same ones every Manifest app follows):
${RULES(spec).map(r=>'- '+r).join('\n')}

Before handing the file back, test it on a phone-sized and a desktop-sized window with no errors in the console, and say what you tested.`;
}

/* ---------- the test brief: for an independent reviewer, ideally a different AI from the one that built the app ---------- */
function testBrief(specIn){
  if(specIn&&specIn.kind==='game')return testBriefGame(specIn);
  const {spec}=tidySpec(specIn),F=spec.features,u=spec.unit;
  const checks=['Opens with no errors in the console, on a phone-sized (390 px) and a desktop-sized window, in light and dark mode.',
    'Makes no network requests and loads nothing from outside: search the file for fetch, XMLHttpRequest, WebSocket, <script src, <link href, @import and url(http. Only the Learn the Ideas links may point to the web.',
    'Every control has a label or aria-label; messages that change are in aria-live areas; focus outlines show; touch targets are at least 44 px.',
    'Every section with a heading folds up when its heading is tapped (with the mouse, a finger, or Enter or Space on the keyboard) and stays as it was left after a reload. Learn the Ideas, On Your Phone, This Version and Credits sit inside one About section, as smaller fold-outs (headings still 44 px to tap); About and the four inside it start closed, the rest start open. A ? in a heading opens its help, and its section if folded, without folding the section. Something the app shows by itself, such as an error, opens its section first.',
    'Text from files, storage or the spec is escaped before it goes into the page (esc), and CSV lists guard against spreadsheet formulas (csv).',
    `The core parts match Manifest core ${CORE_VERSION}: the app's own work should only be in the APP CSS, APP STAGE, APP PANELS and APP CODE sections. Flag any edit to the core.`];
  if(F.board)checks.push(`The grid: zoom in, out and Fit; tapping a ${u.one} in Inspect shows its colour and place; the arrow keys move the selection.`+(spec.boards.length?' Adding and removing boards across and down changes the size and the readout.':' The width slider changes the size.'));
  if(F.picture)checks.push('Picture to grid: choose a photo, a pixel-art picture with transparent pixels, and a file that isn\u2019t a picture (a clear message, no crash). Try every step: crop and auto-trim, background (and picking its colour), adjustments, leaving colours out and Max colours, each Match by and Sample by choice, each dithering choice, clean-up. Paste a picture too.');
  if(F.edit)checks.push(`Editing: paint a line by dragging, fill, erase, pick; undo and redo; clear all edits and undo that. Edits stay after changing a picture setting.`);
  if(F.progress)checks.push(`Progress: Mark placed ticks a ${u.one} and the count goes up; tapping a colour in the legend shows only that colour; Mark all placed and Clear; Reset progress needs a second tap.`);
  if(F.project)checks.push(`Project files: save one (${spec.ext}), reload the page, open it: everything comes back. Also open a damaged file, an empty file and a file from another app: each gives a clear message and nothing breaks.`);
  if(F.export)checks.push('Export: Save picture gives a PNG; each list shows, copies and saves.');
  checks.push('The work is still there after reloading the page; if storage is blocked (private window), the app says it isn\u2019t keeping work.');
  checks.push(`On a phone, from the web address${spec.homeUrl?' ('+spec.homeUrl+')':''}: a card shows the taps that put the app on the Home Screen (Share, Add to Home Screen, Add on iPhone and iPad; on a site with a launcher such as DIS, the iPhone and iPad card offers the launcher instead), "Not now" hides it, and On your phone keeps the steps and a Get the Newest Version button. Opened from the launcher on a Home Screen, ‹ DIS (or the launcher's name) starts the header, above the title and first in tab order, and This Version has Get the Newest Version; nothing floats over the page. With scripts turned off (as in a phone\u2019s file preview), only a note with the web address shows.`);
  return`Please test ${spec.code}: ${spec.name} (version ${spec.version}), a single-file HTML app (attached), made with Manifest ${GEN_VERSION}.
Another AI may have built or changed it. You are the independent tester: check it against the rules and the checklist below rather than trusting it, and don't change the file. Report what you find.

If you can run code or a browser, open the file and try it. If you can't, read the code, and mark the checks you could only judge by reading.

About the app: ${F.board?`a ${u.one} is one cell of the grid; parts included: ${FEATURES.filter(f=>F[f]).join(', ')}; ${spec.palette.length} colours${spec.boards.length?'; boards: '+spec.boards.map(b=>b.name).join(', '):''}`:`it has no grid and no picture parts: its own features are in its APP sections, so test them from what the app shows and says${F.project?'; it saves and opens project files ('+spec.ext+')':''}${F.export?'; it has Export':''}`}.

House rules it must follow:
${RULES(spec).map(r=>'- '+r).join('\n')}

Checks:
${checks.map((c,i)=>(i+1)+'. '+c).join('\n')}

Report in this form:
1. Verdict: ready to publish, or fix first.
2. A table with one row per check: number, pass / fail / couldn't test, and a short note.
3. Problems, most serious first: what goes wrong, how to make it happen, where in the file (the section and a short quote of the code), and a suggested fix.
Be specific and brief. Don't list things that work unless the table needs them.`;
}

/* ---------- plain-text forms of the list fields, for the generator page ---------- */
const lines=t=>String(t||'').split(/\r?\n/).map(l=>l.trim()).filter(l=>l&&!l.startsWith('#'));
/* The form's text fields, read and written. Since 1.10.4 (ARL round 1, ChatGPT D2) writing then reading gives back the same
   spec: a colour's name may have commas in it (the hex colour is the first part after the name that is exactly #RRGGBB), and
   a board keeps its id (written as "id …" after the size, only when it isn't the one its name would give). */
const text={
  palette:{read:t=>lines(t).map(l=>{const p=l.split(',');let i=p.findIndex((x,j)=>j>0&&isHex(x));if(i<0)i=1;
      return{name:p.slice(0,i).join(',').trim(),hex:(p[i]||'').trim().toUpperCase(),code:p.slice(i+1).join(',').trim()}}),
    write:a=>a.map(c=>[c.name,c.hex].concat(c.code?[c.code]:[]).join(', ')).join('\n')},
  boards:{read:t=>lines(t).map(l=>{const m=l.match(/^(.*?)[,:]?\s*(\d+)\s*[x×*]\s*(\d+)\s*(?:,?\s*id\s+([a-z0-9-]+))?\s*$/i);
      return m?{name:m[1].trim()||`${m[2]} × ${m[3]}`,w:+m[2],h:+m[3],...(m[4]?{id:m[4].toLowerCase()}:{})}:null}).filter(Boolean),
    write:a=>a.map(b=>`${b.name}, ${b.w} × ${b.h}`+(b.id&&b.id!==slug(b.name)?`, id ${b.id}`:'')).join('\n')},
  /* a set's colours are split at commas, but pieces that together make one of the palette's names (given as names) stay one name */
  sets:{read:(t,names)=>{const known=new Set((names||[]).map(n=>String(n).trim()));
      return lines(t).map(l=>{const i=l.indexOf(':');if(i<0)return null;const p=l.slice(i+1).split(',').map(x=>x.trim()),out=[];
        for(let j=0;j<p.length;j++){let k=p.length;while(k>j+1&&!known.has(p.slice(j,k).join(', ')))k--;out.push(p.slice(j,k).join(', '));j=k-1}
        return{name:l.slice(0,i).trim(),colours:out.filter(Boolean)}}).filter(Boolean)},
    write:a=>a.map(s=>s.name+': '+s.colours.join(', ')).join('\n')},
  learn:{read:t=>{const by=new Map();for(const l of lines(t)){const p=l.split('|').map(x=>x.trim());if(p.length<3)continue;
      if(!by.has(p[0]))by.set(p[0],[]);by.get(p[0]).push({title:p[1],url:p[2],source:p[3]||''})}return[...by].map(([topic,links])=>({topic,links}))},
    write:a=>a.flatMap(t=>t.links.map(l=>[t.topic,l.title,l.url].concat(l.source?[l.source]:[]).join(' | '))).join('\n')},
  list:{read:t=>lines(t),write:a=>a.join('\n')}};

/* ---------- games: the two briefs, written for the game core (same idea as the picture apps' briefs) ---------- */
const GAME_RULES=spec=>[
  'One file, no server, '+(spec.rooms?'no network calls except the rooms add-on\'s one relay (rooms stay off until the host turns them on, and solo and one-device play never touch the network)':'no network calls')+', no outside code, fonts or pictures. It must run by itself in any modern browser, with no AI or account needed.',
  'Don’t use other apps’ code, assets or colour lists unless they are explicitly offered free, and credit them.',
  `Everything stays in the browser. Use store.get and store.set with keys starting with KEY ("${spec.key}"). Storage is best effort: say so on the menu when the browser isn’t keeping scores (store.ok is false).`,
  'Phone first: works at 380 px wide, touch targets at least 44 px, nothing that needs hover. Light and dark mode both work (the spec’s look.light and look.dark).',
  'Plain words in the interface. Every control has a label. Changes are announced with say(). Computers play with the keyboard.',
  'Old saves keep working: saved keys and their formats don’t change, new fields get defaults, and everything read from storage is checked and tidied first.',
  'Each version updates the app-spec block: version, date, a line in "changes", and any credits.',
  'Phones and tablets open the game from its web address (the spec’s homeUrl), not from a file. The core keeps the Home Screen helper and the preview note working.',
  'Test before publishing: phone and desktop sizes, upright and sideways, light and dark mode, no console errors, and a bot or reach check that plays the game through. An independent review by a different AI is welcome.'];
const ORIENT_WORDS={both:'plays upright and sideways',upright:'plays upright only',sideways:'plays sideways only'};

const PADWORDS=spec=>{
  const P=spec.controls.pad,S=spec.controls.swipe;let t='';
  if(P)t+=`A bar of buttons along the bottom of the screen (${P.rows.map(r=>r.map(c=>c.label+' (id '+c.id+', element p'+c.id+')').join(', ')).join('; then ')}): GAME.button(id, down) is told when one is held or let go, the same as the round buttons. `;
  if(S)t+=`Swipes on the game itself (a drag of ${S.min} px or more; a quick touch that doesn't move is a tap within ${S.tap} ms): GAME.swipe(dir) gets 'left', 'right', 'up', 'down' or 'tap'. `;
  return t};
function briefGame(specIn){
  const {spec}=tidyGameSpec(specIn),B=spec.controls.buttons;
  return`I'm building ${spec.code}: ${spec.name} (version ${spec.version}), a single-file HTML game made with Manifest ${GEN_VERSION} (game core ${GAME_CORE_VERSION}). The file is attached. You may be any AI assistant: nothing here depends on a particular one. It is a game, so it uses the game core, not the picture apps' core.

What I want next:
[Describe the feature or change here.]

How the file is laid out:
- The game spec (name, version, story, colours, controls, orientation, changes, credits) is the JSON block with id "app-spec" at the top. The core reads it at start-up.
- The core parts (the page, saving, sound, the thumbstick and round buttons, Pause, the menu, the frame loop, and home.js, the Home Screen helper) are shared by every game the generator makes. Don't edit them in this file. If a core change is needed, write it up separately so it can go into the generator for all the games.
- The game's own work goes only between the markers: APP CSS (styles), APP STAGE (the game's own parts in the top bar, after Pause and the progress bar), APP PANELS (the game's own elements over the game) and APP CODE (script). The generator keeps these when it upgrades the core.
- The game sets the GAME hooks in APP CODE: start, update(dt), draw, inPlay at least; and layout(view), key, button, stick, how, menuNotes, sections, panel, action, canLeave, swipe, moreButtons, onMusic, onPause, onResume, toMenu, clearInput, onStart, state. They are listed, with what each is for, at the top of the game core and in the comment at the top of APP CODE.
- The screen: the core measures it and gives GAME.layout(view) the play area left for the game: view = {x, y, w, h, mode, upright, hub}. Draw and place things inside it. mode is "deck" (touch screen held upright: the thumbstick and buttons sit on a strip of ${spec.layout.deck} px under the play area, so nothing covers the game), "float" (a phone held sideways: the controls float over the bottom corners and the play area runs to ${spec.layout.float} px from the bottom) ${spec.controls.pad?'"pad" (the touch screen shows the bar of buttons instead: the play area ends where the bar starts), ':''}or "keys" (no touch screen: no controls, ${spec.layout.keys} px at the bottom). The top of the play area is always under the top bar. view.hub is true only if a floating launcher bar is over the page; since game core 0.4 the launcher's buttons sit in the game's own screens instead, so hub stays false and the play area is the same with or without the launcher. To leave Back to DIS off one of the game's own screens, set GAME.hubOn = name => false for it.
- Controls: ${spec.controls.stick?'a thumbstick pinned bottom left (GAME.stick(stick) gives stick.x and stick.y from -1 to 1; stickRun(x) turns that into a running speed)':'no thumbstick'}${B.length?'; round buttons on the right, '+B.map(b=>b.label+' (id '+b.id+', element b'+b.id+')').join(', ')+', the first being the big one in the corner. GAME.button(id, down) tells the game when one is held or let go':'; no round buttons'}. ${PADWORDS(spec)}Keys: P and Escape are taken for Pause; GAME.key(key, down, event) gets the rest while the game is being played and returns true if it used the key. setBtn(id, label, {fill, wait, hot}) changes a button's words and look while playing (a countdown, a button that is not ready, one that pulses), on the round button and the bar button with that id.
- Pause, the menu and the leave question belong to the core. The menu has the title, the story, Play, then folding sections (How to Play from GAME.how, the game's own GAME.sections, then About, which holds On Your Phone, This Version and Credits); GAME.menuNotes puts a best score under Play. Pause has Keep Playing, Sound and Menu${spec.music?', and a Music button beside Sound (GAME.onMusic(on) is told; musicOn says where it stands; the choice is saved)':''}${spec.controls.pad&&(spec.controls.stick||B.length)?', and a Controls button that switches between the thumbstick and the bar of buttons (saved; the game starts with '+(spec.controls.start==='pad'?'the bar':'the thumbstick')+')':''}. GAME.moreButtons(where) adds buttons of the game's own beside Sound on the menu ("menu") and the pause screen ("paused"); they use data-a and are handled in GAME.action. A game's own screens (a win, out of lives) come from GAME.panel(name) and showPanel(name); their buttons use data-a, handled in GAME.action(name, button). When the game is opened from DIS, its ‹ DIS and ↻ buttons ask first if leaving would end a run ("This run will end.", with Keep Playing as the big safe button); GAME.canLeave() says when it's safe to go.
- This game ${ORIENT_WORDS[spec.orientation]}.${spec.orientation==='both'?'':' Held the other way on a phone, the core shows Turn Your Phone, pauses, and waits.'}
- Saving: store.get, store.set, store.json and store.del. Every key starts with KEY ("${spec.key}"). Sound is made in code with A.tone and A.noise, and nothing is loaded.
- Text boxes: while a phone's keyboard is open, view (what GAME.layout gets) is the room above it, and view.keyboard is the keyboard's height (0 when it's closed). Place a chat or a form inside view. The core keeps the top bar and the menus above the keyboard and puts the thumb controls away; W and H stay the whole screen.
- Saving a file: saveFile(name, blob, messageElement), never a download link of your own.
- For tests: window.__gamecore (pause, resume, showPanel, view, stick, setTouch and more). __gamecore.seed(n) makes the random numbers repeat, __gamecore.step(frames, dt) stops the clock and runs that many frames at a fixed timestep (1/60 s by default), and __gamecore.hash() gives a short hash of GAME.state() (or of the canvas) to compare. So that a seeded run repeats, use rand() or rnd(a, b) for random numbers, time things with dt (or __gamecore.time) rather than Date.now or performance.now, and set GAME.state to a small object of what matters (positions, score, level).
${spec.keeper?`- The keeper add-on is on (spec "keeper", app "${spec.keeper.app}", Sheet tab "${spec.keeper.tab}"): KEEPER keeps the family's data where one player chose (one phone, or a Google Sheet in their account through KEEPER.script()), locked with a family key that travels only in the invite link (KEEPER.invite, KEEPER.readInvite). await KEEPER.open({id, key, kind, url}), then KEEPER.put(obj) adds a row and KEEPER.get(since) returns [{seq, at, data}]. Rows are never changed: work out the game from them, and make a fix a new row. Follow house rules K1 to K4 and N2: say where the data goes before anything is sent.\n`:''}${spec.rooms?`- The rooms add-on is on (spec "rooms", up to ${spec.rooms.max} players): ROOMS lets people join on their own devices with a 5-letter code. The host's device holds the one true game and checks every message; each player is sent only what they may see. Show ROOMS.notice(what) and call ROOMS.agree() before ROOMS.host({on}) or ROOMS.join(code, {on}). The comment at the top of the add-on lists everything it does. Follow house rules N1 to N10.\n`:''}${spec.rooms||spec.keeper?'- A new game with an add-on starts as Race to 21, a small working example in APP CODE. If it\u2019s still there, keep its screens for starting and joining, and replace its rules, its board, and How to Play with this game\u2019s own.\n':''}- Helpers: $, esc, clamp, rand, rnd, hash, say (screen readers), setProg (the progress bar), showPanel, stickRun, and W, H, DPR, cv, hudB, safeT, safeB, safeL, safeR, touchUI, dark, reduce.
- How to Play is shown as pictures, with the words folded up under them. Set GAME.pics = () => [{cap, alt, draw}]: cap is two to five words, alt is the whole instruction as a sentence (for screen readers), and draw(c, w, h, k) paints one picture with the game's own drawing functions (c is the game's own context, so they work as they are). k has ready-made pieces: k.press(id, x, y) draws the button or key this device uses, k.move('lr', x, y) the way it moves, and k.finger, k.then, k.path, k.word, k.box, k.circ, k.line, k.poly, k.icon. Up to six pictures share one screen, more become cards (GAME.picsAs = 'cards' or 'screen' decides). GAME.keyNames = {J: 'Space'} names the keys. GAME.how stays as the text under In Words. The core also puts the pictures on the pause screen.
- Every section with a heading in the menu folds up (house rule 10). The core remembers how each was left. A section of the game's own goes in GAME.sections as {id, title, html, open}, with a plain word id.

House rules (the same ones the picture apps follow, as they apply to a game):
${GAME_RULES(spec).map(r=>'- '+r).join('\n')}

Before handing the file back, test it on a phone-sized and a desktop-sized window, upright and sideways, with no errors in the console, and say what you tested.`;
}

function testBriefGame(specIn){
  const {spec}=tidyGameSpec(specIn),B=spec.controls.buttons,one=spec.orientation!=='both';
  const checks=['Opens with no errors in the console, on a phone-sized window held upright (390 × 844) and sideways (844 × 390) and on a desktop-sized one (1280 × 900), in light and dark mode.',
    (spec.rooms?'Makes no network requests until a room is opened or joined, and then only to '+(spec.rooms.relay||'its relay (none is set yet)')+', after a notice that says what is sent and where. Otherwise makes':'Makes')+' no network requests and loads nothing from outside: search the file for fetch, XMLHttpRequest, WebSocket, <script src, <link href, @import and url(http. Only links the game shows as links (such as Make Your Own Game) may point to the web.',
    'Every control has a label or aria-label; messages that change are announced (say); focus outlines show; touch targets are at least 44 px; the whole game can be played from the keyboard on a computer.',
    `The core parts match game core ${GAME_CORE_VERSION}: the game's own work should only be in the APP CSS, APP STAGE, APP PANELS and APP CODE sections. Flag any edit to the core.`,
    'Text from storage or the spec is escaped before it goes into the page (esc).',
    `Layout: on a phone held upright the controls sit on a strip under the play area and cover none of it; sideways they float over the bottom corners; on a computer no controls show until the screen is touched. The game draws and places things inside the play area it is given (GAME.layout), at every size, with nothing hidden by the top bar, the notch or the home bar.`,
    `Controls: ${spec.controls.stick?'the thumbstick is pinned bottom left and moves the player; ':''}${B.length?'each round button ('+B.map(b=>b.label).join(', ')+') works held and let go, and '+(B.length===3?'all three fit on the strip without covering each other; ':''):''}the keys do the same on a computer. Nothing stays stuck when a finger slides off, the window loses focus or the game pauses.`,
    'Pause: the Pause button, P and Escape all pause; the pause screen has Keep Playing, Sound'+(spec.music?', Music':'')+(spec.controls.pad&&(spec.controls.stick||B.length)?', Controls':'')+' and Menu; Keep Playing carries on where it was; Menu goes to the menu. Switching to another tab or app pauses.',
    'Menu: the title, the story, Play, then folding sections. How to Play starts open and the rest start closed; tapping a heading folds it and a reload keeps how each was left. Sound on and off is remembered.',
    'Leaving: with the game opened from the DIS launcher on a Home Screen, ‹ DIS and ↻ sit in the top row of the menu, Back to DIS and Get the Newest Version (with words) on the pause screen under Keep Playing, Sound and Menu, and Back to DIS on the game\'s own end screens and Turn Your Phone; while playing, nothing of the launcher\'s shows. From the pause screen each asks first ("This run will end.") with a big Keep Playing and the other choice on its own row below; Keep Playing goes back to the game (or the pause screen). On the menu both act at once.'];
  checks.push('Pictures: if How to Play shows pictures, each has a caption of two to five words and a full sentence for screen readers, shows the controls this device uses (try a phone and a computer), and is easy to follow without the words. In Words, under them, has the full text. The pause screen has them too.');
  if(spec.controls.pad)checks.push(`The bar of buttons (${spec.controls.pad.rows.map(r=>r.map(c=>c.label).join(', ')).join('; ')}): on a touch screen it sits along the bottom and the game is played above it, covering none of it; each button is at least 44 px each way, none overlap, and each works held and let go; losing focus (switching apps) lets a held button go.${spec.controls.stick||B.length?' The Controls button on the menu and pause screen switches between the bar and the thumbstick, and the choice is still there after a reload.':''}`);
  if(spec.controls.swipe)checks.push('Swipes: dragging on the game left, right, up and down, and a quick tap, each do what the How to Play section says; a small wobble does nothing; swiping while paused or on a menu does nothing.');
  if(spec.music)checks.push('Music: the Music button sits beside Sound on the menu and the pause screen, switches the music on and off at once, and is still how it was left after a reload. Turning Sound off does not leave the music playing.');
  if(one)checks.push(`Orientation: this game ${ORIENT_WORDS[spec.orientation]}. Held the other way on a phone it shows "Turn your phone ${spec.orientation==='upright'?'upright':'sideways'} to play.", pauses, and waits with Keep Playing when turned back. Never on a computer.`);
  checks.push('Saves: scores and settings are still there after a reload, saved under keys that start with "'+spec.key+'"; with storage blocked (a private window) the game says it isn’t keeping scores.');
  checks.push('Play the game from the start to the end, or run its bot, and say how far you got.');
  checks.push(`On a phone, from the web address${spec.homeUrl?' ('+spec.homeUrl+')':''}: a card shows the taps that put the game on the Home Screen, "Not now" hides it, and On Your Phone keeps the steps and a Get the Newest Version button. With scripts turned off (as in a phone’s file preview), only a note with the web address shows.`);
  return`Please test ${spec.code}: ${spec.name} (version ${spec.version}), a single-file HTML game (attached), made with Manifest ${GEN_VERSION} (game core ${GAME_CORE_VERSION}).
Another AI may have built or changed it. You are the independent tester: check it against the rules and the checklist below rather than trusting it, and don't change the file. Report what you find.

If you can run code or a browser, open the file and try it. If you can't, read the code, and mark the checks you could only judge by reading.

About the game: it ${ORIENT_WORDS[spec.orientation]}; controls: ${spec.controls.stick?'a thumbstick':'no thumbstick'}${B.length?', '+B.length+' round button'+(B.length>1?'s':'')+' ('+B.map(b=>b.label).join(', ')+')':', no round buttons'}${spec.controls.pad?', a bar of buttons ('+spec.controls.pad.rows.map(r=>r.map(c=>c.label).join(', ')).join('; ')+')':''}${spec.controls.swipe?', swipes':''}${spec.music?', a Music button':''}${spec.hud.progress?'; it has a progress bar ('+spec.hud.progress.label+')':''}.

House rules it must follow:
${GAME_RULES(spec).map(r=>'- '+r).join('\n')}

Checks:
${checks.map((c,i)=>(i+1)+'. '+c).join('\n')}

Report in this form:
1. Verdict: ready to publish, or fix first.
2. A table with one row per check: number, pass / fail / couldn't test, and a short note.
3. Problems, most serious first: what goes wrong, how to make it happen, where in the file (the section and a short quote of the code), and a suggested fix.
Be specific and brief. Don't list things that work unless the table needs them.`;
}

const api={FONT,appLogo,logoFor,qOut,PRESETS,preset,GEN_VERSION,GEN_DATE,CORE_VERSION,GAME_CORE_VERSION,tidyGameSpec,generateGame,MODULES,FEATURES,SHAPES,BASIC,MARK,tidySpec,generate,readApp,brief,testBrief,RULES,text,
  coreFiles:['core/base.js','core/home.js','core/ribbon.js','core/board.js','core/picture.js','core/edit.js','core/progress.js','core/project.js','core/export.js','core/core.css','html/stage.html','html/size.html','html/picture.html','html/panels.html','core/game.js','core/game.css','core/keeper.js','core/save.js','core/rooms.js','core/pics.js','core/pics.css','core/pics-help.js','core/start-21.js','core/start-live.js','core/start-days.js','core/start.css']};
root.AppGen=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
