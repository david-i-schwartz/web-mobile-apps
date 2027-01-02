/* ---------- game: the shell every game shares (game core 0.9: picture instructions) ----------
   Taken from what Turkey Gets Away, Pablo vs. Oakley and Miko Finds Hazel share: the page, saving, sound, the
   thumbstick and round buttons, keys, pause, menus with folding help, the frame loop and a test hook. 0.2 adds the two
   layouts (upright and sideways), room for the DIS launcher's Back and Refresh buttons, a Turn Your Phone screen for a game
   that plays one way only, and a question before Back or Refresh would end a run.
   0.3 adds, for Turkey Gets Away and Miko Finds Hazel: a bar of buttons (controls.pad) beside the thumbstick, with a Controls
   switch; swipes (controls.swipe); buttons whose words and look change while playing (setBtn); extra buttons on the menu and
   pause screen (GAME.moreButtons); and a Music button beside Sound (spec music).
   0.6 (Kit request 16): a test can seed the game's random numbers (__gamecore.seed), step the game at a fixed timestep
   (__gamecore.step) and compare a short hash of its state (__gamecore.hash), so a scripted playthrough gives the same
   frame every time. Use rand() or rnd(a,b) for the game's random numbers and GAME.state for what the hash covers.
   0.8 (Kit requests 21, 22 and 24): saveFile (core/save.js) for games that save a file; while a phone's keyboard is open, view is
   the room above it, and the top bar and the menus stay there too; hud.wide in the spec for a top bar the width of the screen.
   0.9 (Kit request 33): picture instructions (core/pics.js): a game that sets GAME.pics shows How to Play as pictures, on the menu
   and on the pause screen, and its words fold up under In Words.
   0.10.2 (Kit request 39): the page stays at its own size while playing, so a pinch on the top bar can't zoom it and leave the game stuck.
   Menus, the pause screen, and a game that is played in a scrolling page of words can still be zoomed.
   The game's own code (APP CODE) fills in the GAME hooks below. Don't edit this part in a game file:
   change it in the kit, so every game gets the change. */
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
/* random numbers: rand() is Math.random until a test seeds it (game core 0.6), so play differs every time but a test can repeat it */
let clockRand=null;
const rand=()=>clockRand?clockRand():Math.random();
const rnd=(a,b)=>a+rand()*(b-a);
/* mulberry32: a small, fast generator that gives the same numbers for the same seed */
function clockGen(n){let a=(n>>>0)||1;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)};   /* the same number every time for the same n */

/* The game's spec: name, version, story, controls, sections, changes and credits, written by the generator. */
const SPEC=JSON.parse($('app-spec').textContent);
const VERSION=SPEC.version,DATE=SPEC.date,KEY=SPEC.key;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const mqDark=matchMedia('(prefers-color-scheme: dark)');
let dark=mqDark.matches;
if(mqDark.addEventListener)mqDark.addEventListener('change',e=>{dark=e.matches});
const cv=$('c'),padEl=$('pad');

/* ---------- saving: best effort; every key starts with the game's short name (house rule 4) ---------- */
const store={ok:true,
  get(k){try{return localStorage.getItem(KEY+k)}catch(e){this.ok=false;return null}},
  set(k,v){try{localStorage.setItem(KEY+k,String(v))}catch(e){this.ok=false}},
  del(k){try{localStorage.removeItem(KEY+k)}catch(e){}},
  json(k,def){try{const v=JSON.parse(this.get(k)||'null');return v==null?def:v}catch(e){return def}}};
/* a game that was renamed moves what this browser saved under its old names (SPEC.oldKeys) */
try{for(const ok of SPEC.oldKeys||[]){const old=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith(ok))old.push(k)}
  for(const k of old){const n=KEY+k.slice(ok.length);if(localStorage.getItem(n)==null)localStorage.setItem(n,localStorage.getItem(k));localStorage.removeItem(k)}}}catch(e){}
store.set('v',VERSION);
let soundOn=store.get('sound')!=='0';
let musicOn=!!SPEC.music&&store.get('music')!=='0';   /* the Music button is there only when the spec says music: true */
/* touch controls: the thumbstick with round buttons, or a bar of buttons (controls.pad). A game with both lets the player switch, and the choice is saved. */
const PAD=SPEC.controls.pad,SWIPE=SPEC.controls.swipe,both=!!(PAD&&(SPEC.controls.stick||SPEC.controls.buttons.length));
let ctl=PAD?(both&&['pad','stick'].includes(store.get('ctl'))?store.get('ctl'):SPEC.controls.start):'stick';
const ctlLabel=()=>'Controls: '+(ctl==='stick'?'Thumb Stick':'Buttons');

/* ---------- sound: everything is made here, nothing is loaded. A.tone and A.noise are quiet until a tap starts them. ---------- */
const A={ctx:null,master:null,
  init(){try{if(!this.ctx){const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
      this.ctx=new C();this.master=this.ctx.createGain();this.master.gain.value=0.55;this.master.connect(this.ctx.destination)}
    if(this.ctx.state==='suspended')this.ctx.resume()}catch(e){this.ctx=null}},
  /* a note sliding from f0 to f1 Hz */
  tone(f0,f1,dur,type,vol,delay){if(!soundOn||!this.ctx)return;
    try{const c=this.ctx,t=c.currentTime+(delay||0),o=c.createOscillator(),gn=c.createGain();
      o.type=type||'sine';o.frequency.setValueAtTime(f0,t);if(f1!==f0)o.frequency.exponentialRampToValueAtTime(Math.max(30,f1),t+dur);
      gn.gain.setValueAtTime(0.0001,t);gn.gain.linearRampToValueAtTime(vol||0.3,t+0.012);gn.gain.exponentialRampToValueAtTime(0.0001,t+dur);
      o.connect(gn);gn.connect(this.master);o.start(t);o.stop(t+dur+0.04)}catch(e){}},
  /* a burst of hiss through a low-pass filter at freq Hz */
  noise(dur,vol,freq,delay){if(!soundOn||!this.ctx)return;
    try{const c=this.ctx,t=c.currentTime+(delay||0),n=Math.floor(c.sampleRate*dur),buf=c.createBuffer(1,n,c.sampleRate),d=buf.getChannelData(0);
      for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n);
      const s=c.createBufferSource(),f=c.createBiquadFilter(),gn=c.createGain();
      s.buffer=buf;f.type='lowpass';f.frequency.value=freq||1000;gn.gain.value=vol||0.3;s.connect(f);f.connect(gn);gn.connect(this.master);s.start(t)}catch(e){}}};

/* ---------- the hooks: the game's own code sets these ---------- */
const GAME={
  start:null,       /* () => begin a game (Play, Play Again, Start Over); call showPanel(null) when play begins */
  update:null,      /* (dt) => one step of the game, dt in seconds (at most 0.05); not called while paused */
  draw:null,        /* () => draw a frame on cv */
  layout:null,      /* (view) => after the screen changes size; view is the play area left for the game (see below) */
  inPlay:()=>false, /* () => true while the game is being played, so Pause and the game's keys work */
  onPause:null,onResume:null,   /* () => as play stops and starts again */
  toMenu:null,      /* () => tidy up before the menu shows */
  key:null,         /* (key, down, event) => true if the game used the key; P and Escape are taken for Pause */
  button:null,      /* (id, down) => a round touch button was pressed (down true) or let go */
  stick:null,       /* (stick) => the thumbstick moved: stick.x and stick.y run from -1 to 1 (0 near the middle); stick.on */
  clearInput:null,  /* () => let go of everything held (the window lost focus, the game paused) */
  how:null,         /* () => markup for How to Play; the core adds the silent-switch tip */
  pics:null,        /* () => [pictures] that teach the game (see core/pics.js: {cap, alt, draw or show}); GAME.how is then the text under In Words */
  picsAs:null,      /* 'screen' (all at once) or 'cards' (one at a time); left out, up to six share one screen */
  keyNames:null,    /* {J: 'Space'}: the key that does what a touch button does, for the pictures on a computer; left out, it is the button's id */
  menuNotes:null,   /* () => markup under Play on the menu: a best score, or that this browser isn't saving */
  sections:[],      /* the game's own menu sections, after How to Play: {id, title, html: markup or () => markup, open} */
  panel:null,       /* (name) => markup for the game's own screens (a win, out of lives); showPanel(name) shows one. Opened from the launcher,
                       the core adds Back to DIS at the bottom (game core 0.4, rule G4) */
  hubOn:null,       /* (name) => false to leave Back to DIS off one of the game's own screens */
  action:null,      /* (name, button) => a button with data-a that the core doesn't handle */
  canLeave:null,    /* () => true if leaving the page now loses nothing; default: not playing and not paused */
  swipe:null,       /* (dir) => a swipe on the game: 'left', 'right', 'up', 'down', or 'tap' (a quick touch that didn't move); needs controls.swipe */
  moreButtons:null, /* (where) => markup for extra buttons beside Sound ('menu' or 'paused'): <button class="b" data-a="name">; handle them in action */
  onMusic:null,     /* (on) => the Music button was switched (spec music: true); musicOn says where it stands */
  onStart:null,     /* () => once, just before the menu first shows */
  state:null        /* () => a small plain object of what matters in the game (positions, score, level), for __gamecore.hash();
                       without it the hash covers the canvas's pixels (game core 0.6) */
};

/* ---------- the screen: two layouts, and the parts of it kept clear ----------
   view is the play area left for the game once the top bar, the thumbs, the notch, the home bar and the DIS corner are kept clear:
   view.x, view.y, view.w, view.h (CSS pixels); view.mode: 'keys' (no touch controls), 'deck' (touch controls on a deck below
   the play area: upright phones and tablets), 'float' (touch controls in the bottom corners over it: sideways phones) or
   'pad' (a bar of buttons along the bottom, from controls.pad: the play area ends where the bar starts);
   view.upright (taller than wide) and view.hub (the DIS bar is showing). SPEC.layout says how much room each mode leaves
   under the play area for thumbs: {deck, float, keys}.
   view.keyboard (0.8) is how tall a phone's keyboard is while the player types in a text box, otherwise 0. While it's open, view is
   the room above it, the thumb controls are put away, and view.mode and view.upright stay as they were. */
const LAY=SPEC.layout,ORIENT=SPEC.orientation;
const view={x:0,y:0,w:0,h:0,mode:'keys',upright:true,hub:false,keyboard:0};
/* the keyboard (Kit request 22): it covers the page without changing innerHeight on most phones, so it is measured with visualViewport.
   Some browsers shrink the page instead: fullH remembers how tall it was, so typing never looks like the phone was turned. The browser may
   also slide the page up to show the box, so the part that can be seen runs from top to end. A change under 100 px is an address bar. */
let fullW=0,fullH=0,typedAt=-1e9;
const TYPE_IN='textarea,input:not([type=button]):not([type=submit]):not([type=reset]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]):not([type=image]),[contenteditable]:not([contenteditable="false"])';
const typingIn=()=>{const a=document.activeElement;return a&&a.matches&&a.matches(TYPE_IN)?a:null};
function keyboardNow(){
  const vv=window.visualViewport,w=window.innerWidth,h=window.innerHeight,now=performance.now(),box=typingIn();
  if(box)typedAt=now;
  if(w!==fullW||h>fullH||(!box&&now-typedAt>1000)){fullW=w;fullH=h}
  const tall=Math.round(fullH-(vv?Math.min(h,vv.height*vv.scale):h));   /* times scale, so zooming in isn't a keyboard */
  if(!box||tall<100)return{tall:0,top:0,end:h};
  const top=vv?Math.max(0,vv.offsetTop):0;
  return{tall,top,end:vv?Math.min(h,top+vv.height):h};
}
let W=0,H=0,DPR=1,hudB=60,safeT=0,safeB=0,safeL=0,safeR=0,touchUI=false;
/* The site's launcher (DIS) adds Back and Refresh buttons at the top left (#hh-bar) when a game is opened from it on a Home Screen.
   Keep the top bar and the menus clear of them: slide the top bar over if there's room (sideways phones, computers),
   otherwise drop it below them (upright phones). Taken from Pablo vs. Oakley 0.5.1. */
function clearCorner(){
  const hb=document.getElementById('hh-bar'),hud=$('hud'),ov=$('overlay'),turn=$('turn');
  hud.style.paddingLeft=hud.style.paddingTop='';ov.style.paddingTop='';if(turn)turn.style.paddingTop='';
  let on=false;
  if(hb&&getComputedStyle(hb).display!=='none'){
    const r=hb.getBoundingClientRect();
    if(r.width>0&&r.height>0){
      on=true;
      const h=hud.getBoundingClientRect(),cs=getComputedStyle(hud),padL=parseFloat(cs.paddingLeft)||0,padT=parseFloat(cs.paddingTop)||0;
      const need=r.right+8-h.left,grow=hud.querySelector('#prog,.grow');   /* the left padding that clears the buttons */
      const room=(grow?grow.getBoundingClientRect().width:0)-(need-padL);
      if(need>padL){if(room>=120)hud.style.paddingLeft=need+'px';else hud.style.paddingTop=Math.max(padT,r.bottom+6-h.top)+'px'}
      const os=getComputedStyle(ov),oL=parseFloat(os.paddingLeft)||0,oR=parseFloat(os.paddingRight)||0;
      const pw=Math.min(460,W-oL-oR),pl=(W-pw)/2;
      if(pl<r.right+4)ov.style.paddingTop=Math.max(parseFloat(os.paddingTop)||0,r.bottom+8)+'px';
      if(turn)turn.style.paddingTop=(r.bottom+16)+'px';
    }
  }
  document.body.classList.toggle('hub',on);
  return on;
}
function layout(){
  DPR=Math.min(window.devicePixelRatio||1,2.5);W=window.innerWidth;H=window.innerHeight;
  cv.width=Math.round(W*DPR);cv.height=Math.round(H*DPR);
  const sf=getComputedStyle($('safe'));   /* measured, because env() alone can't be read from script */
  safeT=parseFloat(sf.paddingTop)||0;safeB=parseFloat(sf.paddingBottom)||0;safeL=parseFloat(sf.paddingLeft)||0;safeR=parseFloat(sf.paddingRight)||0;
  const kb=keyboardNow(),root=document.documentElement.style;
  document.body.classList.toggle('typing',kb.tall>0);   /* game.css keeps the top bar and the menus between these two, and hides the thumb controls */
  if(kb.tall){root.setProperty('--kb-top',kb.top+'px');root.setProperty('--kb-under',(H-kb.end)+'px')}
  document.body.dataset.ctl=ctl;          /* body[data-ctl=pad] or body[data-ctl=stick]: set first, so the bar of buttons can be measured */
  view.hub=clearCorner();
  hudB=$('hud').getBoundingClientRect().bottom||60;
  view.upright=fullH>=W;view.keyboard=kb.tall;
  view.mode=!touchUI?'keys':ctl==='pad'?'pad':W>fullH&&fullH<520?'float':'deck';
  /* where the play area ends: above the bar of buttons (measured) in pad mode, otherwise a set room under it */
  const padTop=view.mode==='pad'&&padEl?padEl.getBoundingClientRect().top:0;
  const endY=kb.tall?kb.end:view.mode==='pad'?(padTop||H-LAY.deck):H-LAY[view.mode]-safeB;
  view.x=safeL;view.w=Math.max(0,W-safeL-safeR);view.y=hudB;view.h=Math.max(0,endY-hudB);
  document.body.dataset.mode=view.mode;   /* so a game's CSS can follow it: body[data-mode=float] */
  placeStick();
  checkTurn();
  if(GAME.layout)GAME.layout(view);
}
/* a game that plays one way only shows Turn Your Phone the other way on a phone (Safari can't lock the screen), and pauses */
let turned=false;
function checkTurn(){
  const t=$('turn');if(!t)return;
  const wrong=touchUI&&(ORIENT==='upright'?W>fullH&&fullH<520:ORIENT==='sideways'?fullH>W&&W<520:false);
  if(wrong===turned)return;
  turned=wrong;t.hidden=!wrong;
  if(wrong){pause();say(t.textContent.trim())}
}
/* touch controls show on touch screens, and on any screen once it's touched; computers use the keys */
function setTouch(){if(touchUI)return;touchUI=true;document.body.classList.add('touch');layout()}
if(window.matchMedia&&matchMedia('(pointer: coarse)').matches){touchUI=true;document.body.classList.add('touch')}
addEventListener('touchstart',()=>{setTouch();A.init()},{passive:true});

/* ---------- the thumbstick: pinned in the bottom-left corner (as in Miko Finds Hazel 0.3.2) ----------
   Only touches inside its zone count, measured from the stick's middle, so a touch right of it moves right at once. */
const stick={x:0,y:0,on:false,id:null,ox:0,oy:0};
const stickZone=$('joyZone'),stickBase=$('joyBase'),stickKnob=$('joyKnob'),STICK_R=54;
function stickHome(){const h=stickZone.getBoundingClientRect().height||230+safeB;return{x:92+safeL,y:Math.max(70,h-92-safeB)}}   /* the zone's height, even while it's hidden */
function placeStick(){if(!stickZone||stick.id!==null)return;const h=stickHome();
  stickBase.style.left=stickKnob.style.left=h.x+'px';stickBase.style.top=stickKnob.style.top=h.y+'px'}
function stickMove(e){
  if(e.pointerId!==stick.id)return;
  const r=stickZone.getBoundingClientRect();let dx=e.clientX-r.left-stick.ox,dy=e.clientY-r.top-stick.oy;const d=Math.hypot(dx,dy);
  if(d>STICK_R){dx*=STICK_R/d;dy*=STICK_R/d}
  stickKnob.style.left=(stick.ox+dx)+'px';stickKnob.style.top=(stick.oy+dy)+'px';
  let jx=dx/STICK_R,jy=dy/STICK_R;if(Math.hypot(jx,jy)<0.18)jx=jy=0;
  stick.x=jx;stick.y=jy;if(GAME.stick)GAME.stick(stick);
}
function stickEnd(){if(!stickZone)return;stick.id=null;stick.x=stick.y=0;stick.on=false;stickZone.classList.add('idle');placeStick();if(GAME.stick)GAME.stick(stick)}
if(stickZone){
  stickZone.addEventListener('pointerdown',e=>{
    e.preventDefault();setTouch();A.init();if(stick.id!==null)return;
    const h=stickHome();stick.id=e.pointerId;stick.ox=h.x;stick.oy=h.y;stick.on=true;stickZone.classList.remove('idle');
    try{stickZone.setPointerCapture(e.pointerId)}catch(_){}
    stickMove(e)});
  stickZone.addEventListener('pointermove',stickMove);
  ['pointerup','pointercancel','lostpointercapture'].forEach(t=>stickZone.addEventListener(t,e=>{if(e.pointerId===stick.id)stickEnd()}));
}
/* running speed from the stick: nothing near the middle, then faster the farther out, full speed three-quarters of the way */
const stickRun=x=>{const m=Math.abs(x);return m<0.18?0:Math.sign(x)*Math.min(1,(m-0.18)/0.57)};

/* ---------- round touch buttons (from the spec), held down with a finger ---------- */
document.querySelectorAll('#touch .tb').forEach(el=>{
  const id=el.dataset.b;
  el.addEventListener('pointerdown',e=>{e.preventDefault();setTouch();A.init();el.classList.add('on');try{el.setPointerCapture(e.pointerId)}catch(_){}
    if(GAME.button)GAME.button(id,true)});
  ['pointerup','pointercancel','lostpointercapture'].forEach(t=>el.addEventListener(t,()=>{if(!el.classList.contains('on'))return;el.classList.remove('on');
    if(GAME.button)GAME.button(id,false)}));
});
$('touch').addEventListener('contextmenu',e=>e.preventDefault());

/* ---------- the bar of buttons (controls.pad): the same GAME.button(id, down) as the round buttons; the ids are the spec's ---------- */
document.querySelectorAll('#pad .pb').forEach(el=>{
  const id=el.dataset.p;let lastDown=-1e9;
  const press=()=>{el.classList.add('down');if(GAME.button)GAME.button(id,true)};
  const lift=()=>{if(!el.classList.contains('down'))return;el.classList.remove('down');if(GAME.button)GAME.button(id,false)};
  el.addEventListener('pointerdown',e=>{e.preventDefault();setTouch();A.init();lastDown=performance.now();try{el.setPointerCapture(e.pointerId)}catch(_){}press()});
  ['pointerup','pointercancel','lostpointercapture'].forEach(t=>el.addEventListener(t,lift));
  el.addEventListener('click',()=>{if(performance.now()-lastDown>700){press();lift()}});   /* a keyboard or a switch: Enter or Space is a click with no touch before it */
  el.addEventListener('contextmenu',e=>e.preventDefault());
});
/* change a button's words or look while playing, on the round button and the pad button with that id:
   setBtn('E','Lay Egg'); setBtn('E','3',{fill:0.4,wait:true}); fill 0 to 1 shows a bar filling the button (null takes it away); wait and hot are looks (hot pulses). */
function setBtn(id,label,o){
  for(const el of [$('b'+id),$('p'+id)]){
    if(!el)continue;
    if(typeof label==='string'){const sp=el.querySelector('span');if(sp&&sp.textContent!==label)sp.textContent=label}
    if(o){
      if('fill' in o){if(o.fill==null||o.fill===false)el.classList.remove('filling');else{el.classList.add('filling');el.style.setProperty('--p',String(clamp(+o.fill||0,0,1)))}}
      if('wait' in o)el.classList.toggle('wait',!!o.wait);
      if('hot' in o)el.classList.toggle('hot',!!o.hot);
    }
  }
}
/* switching between the thumbstick and the bar of buttons (only when the game has both) */
function setControls(c){if(!both||c===ctl||!['pad','stick'].includes(c))return;ctl=c;store.set('ctl',c);letGo();layout()}

/* ---------- swipes (controls.swipe): left, right, up, down or tap, on the game itself, while it's being played ---------- */
if(SWIPE){
  let sw=null;
  cv.addEventListener('pointerdown',e=>{if(!paused&&!panelName&&GAME.inPlay())sw={x:e.clientX,y:e.clientY,done:false,t:performance.now()}});
  cv.addEventListener('pointermove',e=>{
    if(!sw||sw.done)return;const dx=e.clientX-sw.x,dy=e.clientY-sw.y;
    if(Math.abs(dx)<SWIPE.min&&Math.abs(dy)<SWIPE.min)return;
    sw.done=true;if(GAME.swipe)GAME.swipe(Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy<0?'up':'down'))});
  cv.addEventListener('pointerup',()=>{if(sw&&!sw.done&&performance.now()-sw.t<SWIPE.tap&&GAME.swipe)GAME.swipe('tap');sw=null});
  cv.addEventListener('pointercancel',()=>{sw=null});
}
cv.addEventListener('contextmenu',e=>e.preventDefault());

function clearInput(){stick.x=stick.y=0;gp.x=gp.y=0;for(const id in gp.down)gp.down[id]=false;if(GAME.clearInput)GAME.clearInput()}
function letGo(){clearInput();stickEnd();document.querySelectorAll('#touch .tb.on').forEach(b=>{b.classList.remove('on');if(GAME.button)GAME.button(b.dataset.b,false)});
  document.querySelectorAll('#pad .pb.down').forEach(b=>{b.classList.remove('down');if(GAME.button)GAME.button(b.dataset.p,false)})}

/* ---------- words for screen readers, and the progress bar in the top bar ---------- */
function say(m){const l=$('live');l.textContent='';l.textContent=m}
let lastProg=-1;
function setProg(p,force){const f=$('fill');if(!f)return;const v=Math.round(clamp(p,0,1)*100);if(v===lastProg&&!force)return;
  lastProg=v;f.style.width=v+'%';$('bar').setAttribute('aria-valuenow',v)}

/* ---------- menus and screens ----------
   One panel over the game. The menu has the title, the story, Play, then sections that fold up and are remembered
   (house rule 10): How to Play open, the rest closed to start. Pause has Keep Playing, Sound and Menu. */
let panelName='menu',paused=false,manual=false;
let leaveGo=null,leaveKind='',leaveBack=null;
const fold={};
const homeBox=$('homeHow');
const soundLabel=()=>'Sound: '+(soundOn?'On':'Off');
const soundBtn=()=>'<button class="b" data-a="sound" aria-pressed="'+soundOn+'">'+soundLabel()+'</button>';
const musicLabel=()=>'Music: '+(musicOn?'On':'Off');
/* beside Sound: Music (if the spec says music), the Controls switch (if the game has a thumbstick and a bar of buttons), then the game's own extras */
const soundRow=where=>soundBtn()+(SPEC.music?'<button class="b" data-a="music" aria-pressed="'+musicOn+'">'+musicLabel()+'</button>':'')
  +(both?'<button class="b" data-a="ctl">'+ctlLabel()+'</button>':'')+(GAME.moreButtons?GAME.moreButtons(where)||'':'');
const body=x=>typeof x==='function'?x():(x||'');
const howText=()=>body(GAME.how)+'<p class="muted">No sound on a phone? Turn off its silent switch.</p>'+(PAD_IDS.length||SPEC.controls&&SPEC.controls.stick?'<p class="muted">A game controller works too: the stick or the D-pad moves, '+PAD_IDS.slice(0,4).map((id,i)=>['A','B','X','Y'][i]+' is '+esc(padName(id))).join(', ')+(PAD_IDS.length?', and ':'')+'Start pauses.</p>':'');
/* 0.9: with GAME.pics, the pictures teach and the words fold up under them */
const hasPics=()=>typeof PICS!=='undefined'&&!!GAME.pics;
const howHtml=()=>hasPics()?PICS.show(GAME.pics,GAME.picsAs)+PICS.words(howText()):howText();
function allSections(){
  const s=[{id:'how',title:'How to Play',open:true,html:howHtml}];
  for(const g of GAME.sections||[])if(g&&/^\w{1,30}$/.test(g.id))s.push(g);
  const M=SPEC.make;
  if(M&&M.tools&&M.tools.length)s.push({id:'make',title:'Make Your Own Game',html:()=>(M.intro?'<p>'+esc(M.intro)+'</p>':'')+'<ul class="links">'
    +M.tools.map(t=>'<li><a href="'+esc(t.url)+'" target="_blank" rel="noopener noreferrer"><b>'+esc(t.name)+'</b>'+esc(t.text)
      +'<small>Opens '+esc(t.url.replace(/^https:\/\/(www\.)?/,'').replace(/\/$/,''))+'</small></a></li>').join('')+'</ul>'
    +(M.note?'<p class="muted">'+esc(M.note)+'</p>':'')});
  /* game core 0.4: On Your Phone, This Version and Credits sit inside one About section, as smaller fold-outs (house rules 10 and G1) */
  s.push({id:'aboutAll',title:'About',kids:[
    {id:'phone',title:'On Your Phone',html:'<div data-home></div>'},
    {id:'about',title:'This Version',html:()=>SPEC.changes.map(c=>'<p>'+esc(c)+'</p>').join('')},
    {id:'credits',title:'Credits',html:()=>SPEC.credits.map(c=>'<p>'+esc(c)+'</p>').join('')
      +'<p class="muted">Made with Manifest '+esc(SPEC.generator)+' (game core '+esc(SPEC.core)+'). Code licensed under '+esc(SPEC.license)+'.</p>'}]});
  return s;
}
function padName(id){const el=$('b'+id)||$('p'+id);const t=el&&(el.getAttribute('aria-label')||el.textContent||'').trim();return t||id}
const flatSections=()=>allSections().flatMap(s=>s.kids?[s,...s.kids]:[s]);
const det=s=>'<details data-k="'+s.id+'"'+(s.kids?' class="kin"':'')+(fold[s.id]?' open':'')+'><summary>'+esc(s.title)+'</summary><div>'+(s.kids?s.kids.map(det).join(''):body(s.html))+'</div></details>';
function menuHtml(){
  return'<div class="hubrow" data-hub="icons"></div><h1 id="pt" class="logo-h">'+esc(SPEC.name)+'</h1>'+(SPEC.story?'<p class="lead">'+esc(SPEC.story)+'</p>':'')
    +'<div class="row"><button class="b go" data-a="play">'+esc(SPEC.playLabel)+'</button></div>'
    +body(GAME.menuNotes)+allSections().map(det).join('')
    +'<div class="row" style="margin-top:12px">'+soundRow('menu')+'</div>';
}
/* game core 0.4.2: inside another page (Manifest's preview, a Claude page) the game doesn't take the focus from that page unless it has it */
function focusIn(el){try{if(window.top!==window&&!document.hasFocus())return;el.focus({preventScroll:true})}catch(e){}}
/* 0.10.2 (Kit request 39): hold the page at its own size while playing. A game whose play screen is a scrolling page (words to read, not
   the canvas) keeps its zoom, for anyone who needs bigger words; pinching back works there. vpWas is the page's own viewport line */
const vpTag=document.querySelector('meta[name=viewport]'),vpWas=vpTag?vpTag.content:'';let zoomHeld=false;
function playsInPage(){
  let e=document.elementFromPoint(view.x+view.w/2,view.y+view.h/2);
  for(;e&&e!==document.body;e=e.parentElement)if(/auto|scroll/.test(getComputedStyle(e).overflowY)&&e.clientWidth>view.w/2)return true;
  return false}
function holdZoom(){
  const on=!panelName&&!playsInPage();if(on===zoomHeld)return;
  zoomHeld=on;document.body.classList.toggle('holdzoom',on);
  if(!vpTag)return;
  const set=()=>{vpTag.content=zoomHeld?vpWas+',maximum-scale=1,user-scalable=no':vpWas};
  /* a page zoomed on the menu goes back to its own size: Chrome only looks at the line again when the scale in it changes, so nudge it first */
  if(on&&window.visualViewport&&visualViewport.scale>1.01){vpTag.content=vpWas.replace(/initial-scale=[\d.]+/,'initial-scale=1.0001')+',maximum-scale=1.0001,user-scalable=no';setTimeout(set,60)}else set()}
document.addEventListener('gesturestart',e=>{if(zoomHeld)e.preventDefault()},{passive:false});   /* Safari */
document.addEventListener('touchmove',e=>{if(zoomHeld&&e.touches.length>1&&e.cancelable)e.preventDefault()},{passive:false});
setInterval(()=>{if(!panelName)holdZoom()},500);   /* a game may show its own page of words a moment after play starts */
function showPanel(name){
  panelName=name;
  const ov=$('overlay'),pn=$('panel'),on=!!name;
  ov.hidden=!on;ov.classList.toggle('top',on&&name!=='menu');
  document.body.classList.toggle('playing',!on);   /* the site's ribbon hides while playing */
  $('hud').classList.toggle('hide',on);$('touch').classList.toggle('hide',on);if(padEl)padEl.classList.toggle('hide',on);
  holdZoom();if(!on){pn.innerHTML='';placeStick();focusIn(cv);return}
  const h=name==='menu'?menuHtml():name==='paused'?'<h2 id="pt">Paused</h2><div class="row"><button class="b go" data-a="resume">Keep Playing</button></div>'
    +'<div class="row">'+soundRow('paused')+'<button class="b" data-a="menu">Menu</button></div>'+(hasPics()?'<details class="howp"><summary>How to Play</summary><div>'+howHtml()+'</div></details>':'')+'<div class="hubrow words" data-hub="words" data-hub-class="b"></div>'
    :name==='leave'?leaveHtml():GAME.panel?(GAME.panel(name)||'')+(GAME.hubOn&&GAME.hubOn(name)===false?'':'<div class="hubrow words" data-hub="back" data-hub-class="b"></div>'):'';
  pn.innerHTML=h;if(homeHint.fill)homeHint.fill(pn);pn.setAttribute('role','dialog');pn.setAttribute('aria-labelledby','pt');pn.scrollTop=0;
  const slot=pn.querySelector('[data-home]');if(slot&&homeBox)slot.appendChild(homeBox);
  const first=pn.querySelector('.go');if(first)focusIn(first);
}
function pause(){if(paused||!GAME.inPlay())return;paused=true;if(GAME.onPause)GAME.onPause();clearInput();showPanel('paused');say('Paused.')}
/* DIS's Back and Refresh buttons ask first if leaving now would end a run (the guard home.js calls) */
const hubShort=()=>{const h=window.HOME_HUB;return h&&h.short?String(h.short):'the launcher'};
function leaveGuard(kind,go){
  const busy=GAME.canLeave?!GAME.canLeave():paused||GAME.inPlay();
  if(!busy)return true;
  leaveBack=panelName;pause();
  leaveGo=go;leaveKind=kind;showPanel('leave');say(kind==='back'?'Go back? This run will end.':'Get the newest version? This run will end.');
  return false;
}
function leaveHtml(){
  const back=leaveKind==='back';
  return'<h2 id="pt">'+(back?'Go Back to '+esc(hubShort())+'?':'Get the Newest Version?')+'</h2><p>This run will end.</p>'
    +'<div class="row"><button class="b go" data-a="stay">Keep Playing</button></div><div class="row"><button class="b" data-a="leave">'+(back?'Go Back':'Get It')+'</button></div>';
}
function stay(){leaveGo=null;if(leaveBack===null)resume();else showPanel(leaveBack)}
function resume(){if(!paused)return;paused=false;A.init();if(GAME.onResume)GAME.onResume();showPanel(null);last=0}
function toMenu(){paused=false;clearInput();if(GAME.toMenu)GAME.toMenu();showPanel('menu')}
$('panel').addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;
  if(a==='play'){A.init();if(GAME.start)GAME.start()}
  else if(a==='resume')resume();
  else if(a==='menu')toMenu();
  else if(a==='stay')stay();
  else if(a==='leave'){const go=leaveGo;leaveGo=null;if(go)go()}
  else if(a==='sound'){soundOn=!soundOn;store.set('sound',soundOn?'1':'0');b.textContent=soundLabel();b.setAttribute('aria-pressed',soundOn);
    if(soundOn){A.init();A.tone(880,880,0.12,'sine',0.16)}}
  else if(a==='music'){musicOn=!musicOn;store.set('music',musicOn?'1':'0');b.textContent=musicLabel();b.setAttribute('aria-pressed',musicOn);if(GAME.onMusic)GAME.onMusic(musicOn)}
  else if(a==='ctl'){setControls(ctl==='stick'?'pad':'stick');b.textContent=ctlLabel();say(ctlLabel()+'.')}
  else if(GAME.action)GAME.action(a,b);
});
$('panel').addEventListener('toggle',e=>{const k=e.target&&e.target.dataset&&e.target.dataset.k;
  if(k&&k in fold){fold[k]=e.target.open;store.set('fold',JSON.stringify(fold))}},true);
$('bP').addEventListener('click',pause);

/* ---------- keys: P or Escape pauses and resumes; the game gets the rest while it's being played ---------- */
addEventListener('keydown',e=>{
  const k=e.key,t=e.target,onBtn=t&&t.closest&&t.closest('button,summary,a');
  if(onBtn&&(k===' '||k==='Enter'))return;
  /* game core 0.4.2 (Kit request 8): keys typed into a text box are the player's words, not Pause or the game's keys */
  if(t&&(t.isContentEditable||(t.closest&&t.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))))return;
  const pk=k==='p'||k==='P'||k==='Escape';
  if(paused){if(pk){resume();e.preventDefault()}return}
  if(!GAME.inPlay())return;
  if(pk){pause();e.preventDefault();return}
  if(GAME.key&&GAME.key(k,true,e)){e.preventDefault();A.init()}
});
addEventListener('keyup',e=>{if(GAME.key)GAME.key(e.key,false,e)});
addEventListener('blur',letGo);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
/* 0.8: the keyboard opened, closed or slid the page: lay out again, let go of what was held, and keep the box being typed in on show */
function showBox(){const a=typingIn();if(!a||!view.keyboard)return;const k=keyboardNow(),r=a.getBoundingClientRect();
  if(r.top<k.top+4||r.bottom>k.end-4)a.scrollIntoView({block:'nearest'})}
function relayout(){const was=view.keyboard;layout();if(view.keyboard&&!was)letGo();if(view.keyboard!==was)showBox()}
let kbSeen='',kbWait=0;
function kbCheck(){kbWait=0;const k=keyboardNow(),s=k.tall?k.tall+','+k.top+','+k.end:'';if(s===kbSeen)return;kbSeen=s;relayout()}
const kbSoon=()=>{if(!kbWait)kbWait=requestAnimationFrame(kbCheck)};
if(window.visualViewport)for(const t of['resize','scroll'])visualViewport.addEventListener(t,kbSoon);
addEventListener('focusin',()=>{if(view.keyboard)showBox();else kbSoon()});
addEventListener('resize',relayout);
addEventListener('load',layout);
/* the DIS bar can arrive or leave after the page is drawn */
try{new MutationObserver(ms=>{if(ms.some(m=>[...m.addedNodes,...m.removedNodes].some(n=>n.id==='hh-bar')))layout()}).observe(document.body,{childList:true})}catch(e){}
addEventListener('orientationchange',()=>setTimeout(layout,250));
/* some phones only allow sound after a finished tap */
['pointerup','touchend','click','keydown'].forEach(ev=>addEventListener(ev,()=>{if(A.ctx&&A.ctx.state==='suspended')A.init()},{passive:true}));

/* ---------- game controllers (game core 0.5): read each frame while one is connected. The left stick or the D-pad is the
   thumbstick; A, B, X, Y, then the shoulder buttons are the game's buttons in the spec's order (round buttons, else the bar);
   Start pauses and resumes. On a menu or pause screen the D-pad moves between buttons and A presses one; B is Keep Playing.
   Standard mapping only (W3C Gamepad): buttons 0 to 3 face, 4 and 5 shoulders, 9 Start, 12 to 15 D-pad. */
const PAD_IDS=(()=>{const r=[...document.querySelectorAll('#touch .tb')].map(e=>e.dataset.b);return r.length?r:[...document.querySelectorAll('#pad .pb')].map(e=>e.dataset.p)})();
const PAD_FACE=[0,1,2,3,4,5];
const gp={on:false,prev:{},down:{},x:0,y:0,moved:false};
function padRead(){
  let list=[];try{list=navigator.getGamepads?[...navigator.getGamepads()].filter(Boolean):[]}catch(e){list=[]}
  const p=list.find(g=>g&&g.connected!==false);if(!p)return null;
  const b=i=>{const x=p.buttons&&p.buttons[i];return!!(x&&(typeof x==='object'?x.pressed||x.value>0.5:x>0.5))};
  let x=+(p.axes&&p.axes[0])||0,y=+(p.axes&&p.axes[1])||0;
  if(b(14))x=-1;else if(b(15))x=1;
  if(b(12))y=-1;else if(b(13))y=1;
  return{x,y,b};
}
function padMenu(press){
  const pn=$('panel');if(!pn)return;
  const items=[...pn.querySelectorAll('button:not([disabled]),summary,a[href]')].filter(e=>e.offsetParent!==null);
  if(!items.length)return;
  const at=items.indexOf(document.activeElement);
  if(press(12)||press(13)){const n=at<0?0:(at+(press(13)?1:-1)+items.length)%items.length;items[n].focus()}
  else if(press(0)){(at>=0?items[at]:pn.querySelector('.go')||items[0]).click()}
  else if(press(1)&&panelName==='paused')resume();
}
function padPoll(){
  const r=padRead();
  if(!r){if(gp.on){gp.on=false;padRelease()}return}
  if(!gp.on){gp.on=true;say('Game controller connected.')}
  const now={};for(const i of [0,1,2,3,4,5,9,12,13,14,15])now[i]=r.b(i);
  const press=i=>now[i]&&!gp.prev[i];
  if(Object.keys(now).some(press))A.init();
  if(press(9)){if(paused)resume();else if(!panelName&&GAME.inPlay())pause()}
  else if(panelName&&!turned)padMenu(press);
  else if(!paused&&!panelName){
    /* the stick: only while no finger is on the thumbstick */
    if(stick.id===null){let x=r.x,y=r.y;const m=Math.hypot(x,y);if(m<0.18)x=y=0;else if(m>1){x/=m;y/=m}
      if(x!==gp.x||y!==gp.y){gp.x=x;gp.y=y;stick.x=x;stick.y=y;stick.on=!!(x||y);if(GAME.stick)GAME.stick(stick)}}
    PAD_FACE.forEach((i,n)=>{const id=PAD_IDS[n];if(!id||now[i]===!!gp.down[id])return;gp.down[id]=now[i];
      for(const el of [$('b'+id),$('p'+id)])if(el)el.classList.toggle(el.id[0]==='b'?'on':'down',now[i]);
      if(GAME.button)GAME.button(id,now[i])});
  }
  gp.prev=now;
}
function padRelease(){
  if(gp.x||gp.y){gp.x=gp.y=0;if(stick.id===null){stick.x=stick.y=0;stick.on=false;if(GAME.stick)GAME.stick(stick)}}
  for(const id in gp.down)if(gp.down[id]){gp.down[id]=false;for(const el of [$('b'+id),$('p'+id)])if(el)el.classList.remove('on','down');if(GAME.button)GAME.button(id,false)}
}
addEventListener('gamepaddisconnected',()=>{if(!padRead()){gp.on=false;padRelease()}});

/* ---------- the frame loop ---------- */
let last=0,clockTime=0,clockFrames=0;   /* game time in seconds and frames run, counted only while the game updates */
function clockTick(dt){if(paused||!GAME.update)return;GAME.update(dt);clockTime+=dt;clockFrames++}
function frame(ts){
  const dt=last?Math.min(0.05,(ts-last)/1000):0;last=ts;
  if(!manual){padPoll();clockTick(dt);if(GAME.draw)GAME.draw()}   /* with the clock stopped, only step() draws (game core 0.6), so a draw that uses chance can't drift */
  requestAnimationFrame(frame);
}
/* ---------- a seeded clock for tests (game core 0.6, Kit request 16) ----------
   seed(n): the game's random numbers (rand, rnd, and Math.random unless {math:false}) come from seed n; seed(null) puts them back.
   step(n, dt): stops the clock (manual) and runs n frames of GAME.update at dt seconds each (default 1/60, at most 0.05), then
   draws once; a paused game doesn't move. While the clock is stopped the screen is drawn only by step(). hash(): 8 hex digits from GAME.state() if the game has it, otherwise from the canvas. */
const clockReal=Math.random;
function clockSeed(n,o){
  if(n==null){clockRand=null;Math.random=clockReal;return null}
  clockRand=clockGen(Math.floor(+n)||0);
  Math.random=o&&o.math===false?clockReal:clockRand;
  return Math.floor(+n)||0;
}
function clockStep(n,dt){
  manual=true;n=Math.max(0,Math.min(100000,Math.floor(n==null?1:+n)||0));
  dt=clamp(+dt||1/60,0.001,0.05);
  for(let i=0;i<n;i++)clockTick(dt);
  if(GAME.draw)GAME.draw();
  return{frames:clockFrames,time:clockTime};
}
function clockFnv(str){let h=0x811c9dc5;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,0x01000193)}return(h>>>0).toString(16).padStart(8,'0')}
function clockHash(){
  if(GAME.state){let o;try{o=GAME.state()}catch(e){o={error:String(e)}}
    return clockFnv(JSON.stringify(o,(k,v)=>typeof v==='number'?Math.round(v*1e6)/1e6:v))}
  try{const d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;let h=0x811c9dc5;
    for(let i=0;i<d.length;i+=4){h^=d[i]|d[i+1]<<8|d[i+2]<<16;h=Math.imul(h,0x01000193)}return(h>>>0).toString(16).padStart(8,'0')}
  catch(e){return'00000000'}
}
/* for the game's own code and for tests: CORE.manual = true stops the clock, so a test can step the game itself */
const CORE={get manual(){return manual},set manual(v){manual=!!v},get paused(){return paused},get panel(){return panelName},get turned(){return turned},
  get ctl(){return ctl},get musicOn(){return musicOn},
  get gamepad(){return{on:gp.on,x:gp.x,y:gp.y,down:{...gp.down}}},padPoll,
  get time(){return clockTime},get frames(){return clockFrames},seed:clockSeed,step:clockStep,hash:clockHash,rand,
  pause,resume,toMenu,showPanel,layout,stick,setTouch,view,leaveGuard,setBtn,setControls};
window.__gamecore=CORE;   /* for tests: the same object, from outside the page's own code */

function boot(){
  const saved=store.json('fold',{});
  for(const s of flatSections())fold[s.id]=saved&&typeof saved[s.id]==='boolean'?saved[s.id]:!!s.open;
  homeHint({code:SPEC.code,name:SPEC.name,url:SPEC.homeUrl||'',key:KEY,mount:homeBox,version:VERSION,guard:leaveGuard,slots:true});
  layout();
  if(GAME.onStart)GAME.onStart();
  showPanel('menu');
  requestAnimationFrame(frame);
}
