/* ---------- playing over days: each player at home, a turn when it suits them (KEEPER, house rules N2 and K1 to K4) ----------
   One player, the keeper, chooses where the family's moves are kept. The store only adds rows, so the game is worked out from them,
   oldest first, with the rules above: {k:'join', by, name, trust}, {k:'add', by, n, moves}, and {k:'again', by, moves}. */
const MOST=12;
let F=null,G=null,screen='start',seen=0,busy=false,link=null,draft=null;   /* F: this device's family {id, key, kind, url, name, keeper, mine: [player ids]} */
const mine=id=>!!F&&F.mine.includes(id);
const show=s=>{screen=s;showPanel(s)};
const saveFam=()=>store.set('fam',JSON.stringify(F));
const isId=s=>typeof s==='string'&&/^[a-z0-9]{6,32}$/.test(s);
function readFam(){const o=store.json('fam',null);
  return o&&isId(o.id)&&typeof o.key==='string'&&(o.kind==='local'||KEEPER.goodUrl(o.url))&&Array.isArray(o.mine)?
    {id:o.id,key:o.key,kind:o.kind==='sheet'?'sheet':'local',url:o.kind==='sheet'?o.url:'',name:tidy(o.name,24)||'Our Family',keeper:tidy(o.keeper,NAME_MAX),mine:o.mine.filter(isId).slice(0,MOST)}:null}
function takeRow(d){
  if(!d||typeof d!=='object'||!isId(d.by))return;
  if(d.k==='join'){if(seat(G,d.by)<0&&addPlayer(G,d.by,d.name,MOST)){const p=G.players[G.players.length-1];p.trust=d.trust!=='no';G.last=p.name+' joined.'}}
  else if(d.k==='add')move(G,d.by,d.n,d.moves);
  else if(d.k==='again'&&seat(G,d.by)>=0&&d.moves===G.moves)again(G)}
/* read the rows added since last time; quiet: only show the board again if something changed */
async function pull(quiet){
  if(!F||busy)return;const was=seen,f=F,had=err;
  try{const rows=await KEEPER.get(seen);if(F!==f)return;for(const r of rows)if(r.seq>seen){takeRow(r.data);seen=r.seq}
    err=''}
  catch(e){if(F!==f)return;err='The family’s store can’t be reached. Check the connection, then try again.'}
  if(!quiet||(screen==='board'&&(seen!==was||err!==had))){show('board');if(seen!==was)say(G.last+' '+nowWords(G,mine))}}
async function post(row){
  if(busy)return false;busy=true;let ok=false;
  try{await KEEPER.put(row);ok=true}catch(e){err=F&&F.kind==='sheet'?'The family’s store can’t be reached, so that wasn’t saved. Try again in a minute.':e.message||'That couldn’t be saved.'}
  busy=false;return ok}
async function openFam(f){F=f;G=newGame();seen=0;await KEEPER.open(f)}
function drop(){KEEPER.close();F=null;G=null;seen=0}

/* the keeper starts a family; the others join with the invite link */
async function begin(){
  const d=draft,f={id:KEEPER.newId(16),key:KEEPER.newKey(),kind:d.kind,url:d.kind==='sheet'?d.url:'',name:d.fam,keeper:d.nick,mine:[KEEPER.newId(12)]};
  try{await openFam(f);if(!await post({k:'join',by:f.mine[0],name:d.nick,trust:'yes'}))throw new Error(err)}
  catch(e){drop();err=e.message;return show('new')}
  saveFam();draft=null;err='';await pull()}
async function enter(trust){
  const v=link,nick=tidy(val('nick'),NAME_MAX);if(!v)return show('start');
  if(!nick){err='Type a nickname first.';return show('notice')}
  const f={id:v.f,key:v.k,kind:'sheet',url:v.u,name:tidy(v.o.n,24)||'A Family',keeper:tidy(v.o.kn,NAME_MAX),mine:[KEEPER.newId(12)]};
  try{await openFam(f);if(!await post({k:'join',by:f.mine[0],name:nick,trust:trust?'yes':'no'}))throw new Error(err)}
  catch(e){drop();err='The family’s store can’t be reached. Check the connection, then try again.';return show('notice')}
  saveFam();link=null;err='';await pull()}
const inviteLink=()=>KEEPER.invite(/^https?:$/.test(location.protocol)?location.origin+location.pathname:SPEC.homeUrl,{n:F.name,kn:F.keeper});
/* a link to a family kept on one phone would open nothing, so only a Sheet's link is taken */
const readLink=t=>{const v=KEEPER.readInvite(t);return v&&v.u?v:null};

GAME.start=async()=>{err='';
  if(!KEEPER.ok()){err='This browser can’t lock the family’s moves, so the game can’t run here. Open it from its web address in Safari or Chrome.';return show('start')}
  link=readLink(location.hash);const f=readFam();
  if(f&&!(link&&link.f!==f.id)){try{await openFam(f);await pull()}catch(e){drop();err=e.message;show('start')}}
  else show(link?'notice':'start')};
GAME.toMenu=()=>{F=null;screen='menu'};
GAME.canLeave=()=>true;   /* every move is already in the store */
GAME.menuNotes=()=>store.ok?'':'<p class="warn">This browser isn’t keeping anything, so a family can’t be started here.</p>';
GAME.panel=s=>{
  if(s==='start')return'<h2 id="pt">Play Over Days</h2>'+warn()+'<p>Everyone plays from home and takes a turn when it suits them. One player, the keeper, chooses where the family’s moves are kept.</p>'
    +row(btn('new','Start a Family',true))+row(btn('link','Join With an Invite Link'))+row(btn('menu','Menu'));
  if(s==='new'){const d=draft||{};return'<h2 id="pt">Start a Family</h2>'+warn()+'<form data-go="made">'+box('fam','Family name',d.fam,'maxlength="24"')+box('nick','Your nickname',d.nick)
    +'<fieldset><legend>Where should the moves be kept?</legend><label class="pick"><input type="radio" name="kind" value="local"'+(d.kind!=='sheet'?' checked':'')+'> On this device only: pass it around</label>'
    +'<label class="pick"><input type="radio" name="kind" value="sheet"'+(d.kind==='sheet'?' checked':'')+'> In a Google Sheet in my account: players in other homes</label></fieldset>'
    +'<div class="row"><button class="b go" type="submit">Next</button></div></form>'+row(btn('start','Back'))}
  if(s==='sheet')return'<h2 id="pt">Set Up Your Google Sheet</h2>'+warn()+'<p>You do this once, on a computer. Nobody else needs a Google account.</p><ol>'
    +'<li>Open <b>sheets.new</b>, and give the new Sheet a name.</li><li>Choose <b>Extensions</b>, then <b>Apps Script</b>.</li>'
    +'<li>Delete what’s there, paste in the script from the button below, and save.</li>'
    +'<li>Choose <b>Deploy</b>, then <b>New deployment</b>, and the type <b>Web app</b>. Set Execute as to <b>Me</b>, and Who has access to <b>Anyone</b>. Then choose Deploy.</li>'
    +'<li>Google asks you to allow the script. It may say it hasn’t verified the app: choose <b>Advanced</b>, then <b>Go to</b> your project.</li><li>Copy the <b>Web app URL</b>, and paste it here.</li></ol>'
    +row(btn('script','Copy the Script'))+'<p class="muted" id="copied" role="status"></p><details><summary>Show the Script</summary><div><pre tabindex="0">'+esc(KEEPER.script())+'</pre></div></details>'
    +'<form data-go="url">'+box('url','Web app URL',draft&&draft.url,'maxlength="400" inputmode="url"')+'<div class="row"><button class="b go" type="submit">Check It</button></div></form>'+row(btn('new','Back'));
  if(s==='promise')return'<h2 id="pt">The Keeper’s Promise</h2>'+warn()+'<p>The family’s nicknames and moves will be kept '+(draft&&draft.kind==='sheet'?'in your Google Sheet, at '+esc(draft.url.replace(/^https:\/\//,'').slice(0,60))+'…':'on this device only')
    +', locked with a family key. You hold the key too, so the family is trusting you not to change anything behind their backs.</p>'+row(btn('begin','I Promise',true))+row(btn('new','Back'));
  if(s==='link')return'<h2 id="pt">Join With an Invite Link</h2>'+warn()+'<form data-go="read">'+box('url','The link the keeper sent you','','maxlength="2000" inputmode="url"')+'<div class="row"><button class="b go" type="submit">Next</button></div></form>'+row(btn('start','Back'));
  if(s==='notice'&&link){const k=tidy(link.o.kn,NAME_MAX)||'The keeper';return'<h2 id="pt">Join '+esc(tidy(link.o.n,24)||'a Family')+'</h2>'+warn()
    +'<p><b>What this sends:</b> your nickname and your moves, to a Google Sheet in '+esc(k)+'’s account, at '+esc(link.u.replace(/^https:\/\//,'').slice(0,60))+'…. They’re locked with the family key in your link, so the Sheet shows only gibberish. '+esc(k)+' holds that key too, and promised not to change anything behind your back.</p>'
    +'<form data-go="trust">'+box('nick','Your nickname',store.get('nick'))+'<div class="row"><button class="b go" type="submit">Join, I Trust '+esc(k)+'</button></div></form>'
    +row(btn('unsure','Join, but I’d Rather It Were Kept Elsewhere'))+row(btn('start','Cancel'))}
  if(s==='more')return'<h2 id="pt">Add a Player on This Device</h2>'+warn()+'<form data-go="added">'+box('nick','Nickname','')+'<div class="row"><button class="b go" type="submit">Add</button></div></form>'+row(btn('board','Back'));
  if(s==='quit')return'<h2 id="pt">Leave '+esc(F?F.name:'')+'?</h2><p>'+(F&&F.kind==='local'?'This deletes the family’s game, because it’s kept only on this device.':'This device forgets the family. Its moves stay in the keeper’s Sheet, and end for everyone only if the keeper deletes that Sheet. To come back, you’ll need the invite link.')+'</p>'
    +row(btn('board','Keep Playing',true))+row(btn('left','Leave'));
  if(s==='board'&&F&&G){const unsure=G.players.filter(p=>p.trust===false).map(p=>p.name);
    return'<h2 id="pt">'+esc(F.name)+'</h2>'+warn()+board(G,mine)+(G.winner>=0?row(btn('again','Play Again',true)):'')
      +(unsure.length?'<p class="muted">'+esc(unsure.join(', '))+' would rather the moves were kept somewhere else.</p>':'')
      +(F.kind==='sheet'?row(btn('pull','Check for New Moves'),btn('invite','Copy the Invite Link'))+'<p class="muted" id="copied" role="status"></p>':'')
      +row(btn('more','Add a Player Here'),btn('quit','Leave'))+row(btn('menu','Menu'))}
  return''};
async function act(a){
  if(busy)return;
  if(['start','new','link','more','quit','board'].includes(a)){err='';if(a==='start')link=null;show(a)}
  else if(a==='made'){const k=document.querySelector('#panel input[name=kind]:checked');draft=Object.assign(draft||{},{fam:tidy(val('fam'),24),nick:tidy(val('nick'),NAME_MAX),kind:k&&k.value==='sheet'?'sheet':'local'});
    if(!draft.fam||!draft.nick){err='Type a family name and your nickname.';return show('new')}
    err='';store.set('nick',draft.nick);show(draft.kind==='sheet'?'sheet':'promise')}
  else if(a==='script')copy(KEEPER.script(),'copied');
  else if(a==='url'){draft.url=val('url').trim();
    if(!KEEPER.goodUrl(draft.url)){err='That doesn’t look like a Web app URL. It starts with https://script.google.com/macros/s/ and ends with /exec.';return show('sheet')}
    busy=true;err='';say('Checking.');try{await KEEPER.check(draft.url)}catch(e){err='That store can’t be reached. Check that Who has access is set to Anyone, then try again.'}
    busy=false;show(err?'sheet':'promise')}
  else if(a==='begin')await begin();
  else if(a==='read'){link=readLink(val('url'));err=link?'':'That isn’t an invite link for this game. Ask the keeper to send it again.';show(link?'notice':'link')}
  else if(a==='trust'||a==='unsure')await enter(a==='trust');
  else if(!F)return;
  else if(a==='added'){const id=KEEPER.newId(12),name=tidy(val('nick'),NAME_MAX);
    if(!name||G.players.length>=MOST){err=name?'This family is full.':'Type a nickname first.';return show('more')}
    if(await post({k:'join',by:id,name,trust:'yes'})){F.mine.push(id);saveFam();err='';await pull()}else show('more')}
  else if(/^add[123]$/.test(a)){if(await post({k:'add',by:G.players[G.turn].id,n:+a[3],moves:G.moves})){A.tone(660,880,0.1,'sine',0.16);await pull()}else show('board')}
  else if(a==='again'){if(await post({k:'again',by:F.mine[0],moves:G.moves}))await pull();else show('board')}
  else if(a==='pull')await pull();
  else if(a==='invite')copy(inviteLink(),'copied');
  else if(a==='left'){if(F.kind==='local')store.del('ev:'+F.id);store.del('fam');drop();show('start');say('This device left the family.')}}
GAME.action=act;
/* look for new moves when the player comes back to the page, and once a minute while the board is open */
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&screen==='board')pull(true)});
setInterval(()=>{if(!document.hidden&&screen==='board'&&F&&F.kind==='sheet')pull(true)},60000);
GAME.state=()=>({screen,G});
/* How to Play as pictures; the words below fold up under them */
GAME.pics=()=>[
  {cap:'Start a family',alt:'One player, the keeper, starts the family and sends everyone the invite link.',show:[PICS.btn('Start a Family'),[PICS.icon('link',26),PICS.icon('people',28)]]},
  {cap:'Add 1, 2, or 3',alt:'On your turn, add 1, 2, or 3 to the total.',show:[PICS.text('12'),PICS.tap(PICS.btn('+3')),PICS.text('15')]},
  {cap:'Take your time',alt:'There is no hurry: a turn can wait for days.',show:[PICS.icon('calendar',28),PICS.btn('+1')]},
  {cap:'Reach 21 to win',alt:'Whoever reaches 21 wins.',show:[PICS.text('19'),PICS.btn('+2'),[PICS.text('21'),PICS.icon('star',26)]]}];
GAME.how=()=>'<p>Take turns adding 1, 2, or 3 to the total. Whoever reaches 21 wins.</p><p>There’s no hurry: a turn can wait for days. The keeper starts the family, and sends everyone the invite link.</p>';
GAME.sections=[{id:'privacy',title:'Where Your Moves Are Kept',html:'<p>The keeper chooses: on one device, or in a Google Sheet in the keeper’s own account. The game contacts only that Sheet, and nothing until you’ve seen where it is.</p><p>Everything is locked with a family key before it’s sent. The key travels only in the invite link, so send that to family only. The keeper holds the key too, so this is a promise, not a vault.</p><p>Moves stay until the keeper deletes the Sheet, which ends the family for everyone. Leaving a family makes this device forget it.</p>'}];
