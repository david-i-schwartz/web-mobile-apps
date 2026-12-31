/* ---------- playing live: everyone on their own device, in one room (ROOMS, house rules N1 to N7) ----------
   The host's device holds the one true game, G. A player sends {k:'hi', name} and {k:'add', n, moves}; the host checks each one with
   the rules above and sends everyone {k:'view', G}. A game with secrets must send each player only what that player may see. */
let mode='',G=null,screen='start',rate={};   /* mode: '' (no game), 'one' (around this device), 'host', or 'player' */
const SENDS='nicknames and moves',MOST=()=>SPEC.rooms.max+1;
const mine=id=>mode==='one'||id===(mode==='host'?'host':ROOMS.id);
const show=s=>{screen=s;showPanel(s)};
/* a view from the host, or a game saved before a reload, is checked before it's used */
function readGame(o){
  if(!o||typeof o!=='object'||!Array.isArray(o.players)||o.players.length>33)return null;
  const int=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b,n=o.players.length;
  if(!int(o.total,0,GOAL)||!int(o.moves,0,1e6)||!int(o.turn,0,Math.max(0,n-1))||!int(o.winner,-1,n-1))return null;
  const players=o.players.map(p=>({id:tidy(p&&p.id,40),name:tidy(p&&p.name,NAME_MAX)||'Player',away:!!(p&&p.away)}));
  return{players,turn:o.turn,total:o.total,moves:o.moves,last:tidy(o.last,60),winner:o.winner}}
/* the game changed: show it, and if this is the host, keep it for a reload and send it to everyone */
function changed(){
  err='';if(mode==='host'){store.set('room',JSON.stringify(G));ROOMS.send({k:'view',G})}
  show('board');say(G.last+' '+nowWords(G,mine))}

function openRoom(back){
  const name=tidy(val('nick'),NAME_MAX);
  if(!back){if(!name){err='Type a nickname first.';return show('host')}store.set('nick',name);G=newGame();addPlayer(G,'host',name,MOST())}
  mode='host';rate={};err='';show('wait');
  const on={open(){changed()},
    msg(m,id){if(!G||!m||typeof m!=='object')return;
      const now=Date.now(),r=rate[id]&&now-rate[id].t<1000?rate[id]:(rate[id]={t:now,n:0});if(++r.n>8)return;   /* too many at once: dropped (N6) */
      if(m.k==='hi'){const was=G.players.length;if(addPlayer(G,id,m.name,MOST())){if(G.players.length>was)G.last=G.players[was].name+' joined.';changed()}}
      else if(m.k==='add'){if(move(G,id,m.n,m.moves))changed();else ROOMS.send({k:'view',G},id)}},
    join(id){const at=G?seat(G,id):-1;if(at>=0){G.players[at].away=false;changed()}},
    away(id){const at=G?seat(G,id):-1;if(at>=0){G.players[at].away=true;changed()}},
    lost(){say('The connection dropped. Trying again.')},closed(why,words){over(words)}};
  try{if(back)ROOMS.resume(on);else{ROOMS.agree();ROOMS.host({on})}}catch(e){over(e.message)}}
function joinRoom(back){
  const code=ROOMS.okCode(val('code')),name=tidy(back?store.get('nick'):val('nick'),NAME_MAX);
  if(!back){if(!code||!name){err=code?'Type a nickname first.':'A room code is 5 letters.';return show('join')}store.set('nick',name)}
  mode='player';G=null;err='';show('wait');
  const hi=()=>ROOMS.send({k:'hi',name});
  const on={open:hi,msg(m){const v=m&&m.k==='view'?readGame(m.G):null;if(v){G=v;changed()}},
    host(there){if(there)hi();else say('The host’s device dropped out. Waiting for it.')},
    lost(){say('The connection dropped. Trying again.')},closed(why,words){over(words)}};
  try{if(back)ROOMS.resume(on);else{ROOMS.agree();ROOMS.join(code,{on})}}catch(e){over(e.message)}}
/* the room ended, or never opened: say why, and offer play around one device (N1) */
function over(words){mode='';G=null;store.del('room');err=words;show('start');say(words)}
function leave(){if(mode==='host'||mode==='player')ROOMS.leave();mode='';G=null;err='';store.del('room')}

GAME.start=()=>{leave();show('start')};
GAME.toMenu=()=>{leave()};
GAME.canLeave=()=>!G;
/* on the menu: a room this page was opened with, or one a reload interrupted */
GAME.menuNotes=()=>{const back=ROOMS.saved(),code=ROOMS.invited();
  return back&&(back.role==='player'||readGame(store.json('room',null)))?row(btn('back','Go Back to Room '+back.code)):code?row(btn('join','Join Room '+code)):''};
GAME.panel=s=>{
  const nick=box('nick','Your nickname',store.get('nick')),
    tabs=ROOMS.ways[0]==='tabs'?'<p class="muted">For now, a room works only between tabs on one computer.</p>':'';
  if(s==='start')return'<h2 id="pt">How Will You Play?</h2>'+warn()+row(btn('host','Open a Room',true))+row(btn('join','Join a Room'))+row(btn('one','Play on This Device'))
    +'<p class="muted">In a room, everyone plays on their own device, in the same place or far apart. Play on This Device never uses the network: pass it around.</p>'+row(btn('menu','Menu'));
  if(s==='host')return'<h2 id="pt">Open a Room</h2>'+warn()+tabs+'<form data-go="open">'+nick+ROOMS.notice(SENDS)+'<div class="row"><button class="b go" type="submit">Open the Room</button></div></form>'+row(btn('start','Back'));
  if(s==='join')return'<h2 id="pt">Join a Room</h2>'+warn()+tabs+'<form data-go="enter">'+box('code','Room code',ROOMS.invited(),'maxlength="9" autocapitalize="characters"')+nick+ROOMS.notice(SENDS)
    +'<div class="row"><button class="b go" type="submit">Join</button></div></form>'+row(btn('start','Back'));
  if(s==='wait')return'<h2 id="pt">Connecting…</h2>'+row(btn('stop','Stop'));
  if(s==='board'&&G){const link=mode==='host'?ROOMS.invite():'',stuck=mode==='host'&&G.winner<0&&G.players.length>1&&G.players[G.turn].away;
    return'<h2 id="pt">'+(mode==='one'?'Race to 21':'Room '+esc(ROOMS.code))+'</h2>'+board(G,mine)
      +(stuck?row(btn('skip','Skip '+G.players[G.turn].name)):'')+(G.winner>=0&&mode!=='player'?row(btn('again','Play Again',true)):'')
      +(link?row(btn('link','Copy the Invite Link'))+'<p class="muted" id="copied" role="status"></p>':'')
      +row(btn('stop',mode==='host'?'Close the Room':mode==='player'?'Leave the Room':'Stop'))}
  return''};
function act(a){
  if(a==='start'||a==='host'||a==='join'){err='';show(a)}
  else if(a==='open')openRoom();
  else if(a==='enter')joinRoom();
  else if(a==='back'){const r=ROOMS.saved();if(!r)return;if(r.role==='host'){G=readGame(store.json('room',null));openRoom(true)}else joinRoom(true)}
  else if(a==='one'){leave();mode='one';G=newGame();addPlayer(G,'p1','Player 1',2);addPlayer(G,'p2','Player 2',2);changed()}
  else if(a==='stop'){leave();show('start')}
  else if(a==='link')copy(ROOMS.invite(),'copied');
  else if(!G)return;
  else if(/^add[123]$/.test(a)){const n=+a[3];
    if(mode==='player')ROOMS.send({k:'add',n,moves:G.moves});
    else if(move(G,mode==='one'?G.players[G.turn].id:'host',n,G.moves)){A.tone(660,880,0.1,'sine',0.16);changed()}}
  else if(a==='skip'){skip(G);changed()}
  else if(a==='again'&&mode!=='player'&&again(G))changed()}
GAME.action=act;
GAME.state=()=>({mode,screen,G});
/* How to Play as pictures; the words below fold up under them */
GAME.pics=()=>[
  {cap:'Open a room',alt:'One player opens a room and reads out its 5-letter code.',show:[PICS.btn('Open a Room'),PICS.say('ABCDE')]},
  {cap:'Everyone else joins',alt:'Everyone else types the code on their own device to join.',show:[PICS.field('ABCDE'),PICS.btn('Join')]},
  {cap:'Add 1, 2, or 3',alt:'On your turn, add 1, 2, or 3 to the total.',show:[PICS.text('12'),PICS.tap(PICS.btn('+3')),PICS.text('15')]},
  {cap:'Reach 21 to win',alt:'Whoever reaches 21 wins.',show:[PICS.text('19'),PICS.btn('+2'),[PICS.text('21'),PICS.icon('star',26)]]}];
GAME.how=()=>'<p>Take turns adding 1, 2, or 3 to the total. Whoever reaches 21 wins.</p><p>To play on your own devices, one player opens a room and reads out its 5-letter code. Everyone else joins with it. The room ends when that player closes it.</p>';
