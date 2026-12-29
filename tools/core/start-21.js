/* ---------- the example: Race to 21 ----------
   A small working game, here to show the add-on at work. Replace it with your own: keep the screens for starting and joining,
   and change the rules (newGame, addPlayer, move), what a player sees (board), and How to Play.
   Players take turns adding 1, 2, or 3 to one shared total. Whoever reaches 21 wins. */
const GOAL=21,NAME_MAX=16;
const tidy=(t,n)=>String(t==null?'':t).replace(/[\u0000-\u001f\u007f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,n);
const newGame=()=>({players:[],turn:0,total:0,moves:0,last:'',winner:-1});
const seat=(G,id)=>G.players.findIndex(p=>p.id===id);
function addPlayer(G,id,name,most){
  name=tidy(name,NAME_MAX);if(!name||G.players.length>=most)return false;
  const at=seat(G,id);if(at>=0){G.players[at].away=false;return true}
  let n=name,k=2;while(G.players.some(p=>p.name.toLowerCase()===n.toLowerCase()))n=name.slice(0,NAME_MAX-3)+' '+(k++);
  G.players.push({id,name:n,away:false});return true}
/* the rules, in one place: a move counts only if it's that player's turn and it's the next move, so one that arrives twice does nothing */
function move(G,id,add,moves){
  if(G.winner>=0||G.players.length<2||seat(G,id)!==G.turn||moves!==G.moves||![1,2,3].includes(add))return false;
  G.total=Math.min(GOAL,G.total+add);G.moves++;G.last=G.players[G.turn].name+' added '+add+'.';
  if(G.total===GOAL)G.winner=G.turn;else G.turn=(G.turn+1)%G.players.length;
  return true}
function skip(G){if(G.winner>=0||!G.players.length)return;G.last=G.players[G.turn].name+' was skipped.';G.moves++;G.turn=(G.turn+1)%G.players.length}
function again(G){if(G.winner<0)return false;G.turn=(G.winner+1)%G.players.length;G.total=0;G.winner=-1;G.moves++;G.last='A new game.';return true}

/* what everyone sees; mine(id) says which players are on this device. Text from other people always goes through esc */
let err='';
const warn=()=>err?'<p class="warn" role="alert">'+esc(err)+'</p>':'';
const btn=(a,words,go)=>'<button type="button" class="b'+(go?' go':'')+'" data-a="'+a+'">'+esc(words)+'</button>';
const row=(...b)=>'<div class="row">'+b.join('')+'</div>';
const box=(id,words,value,more)=>'<label class="f" for="'+id+'">'+esc(words)+'</label><input class="f" id="'+id+'" type="text" value="'+esc(value||'')+'" autocomplete="off" spellcheck="false" '+(more||'maxlength="'+NAME_MAX+'"')+'>';
const nowWords=(G,mine)=>G.winner>=0?G.players[G.winner].name+' wins!':G.players.length<2?'Waiting for a second player.':
  mine(G.players[G.turn].id)?G.players[G.turn].name+', it’s your turn.':'Waiting for '+G.players[G.turn].name+'.';
function board(G,mine){
  const p=G.players[G.turn],on=G.winner<0&&G.players.length>1&&mine(p.id),some=G.players.some(x=>!mine(x.id));
  return'<p class="total"><b>'+G.total+'</b> of '+GOAL+'</p><p class="lead">'+esc(nowWords(G,mine))+'</p>'+(G.last?'<p class="muted">'+esc(G.last)+'</p>':'')
    +(on?'<div class="row adds">'+[1,2,3].map(n=>btn('add'+n,'+'+n,true)).join('')+'</div>':'')
    +'<ul class="who">'+G.players.map((x,i)=>'<li'+(i===G.turn&&G.winner<0?' class="now"':'')+'>'+esc(x.name)+(some&&mine(x.id)?' (here)':'')+(x.away?' (away)':'')+'</li>').join('')+'</ul>'}

/* the canvas is only a backdrop here: this game is played on its panels */
const g=cv.getContext('2d');
GAME.draw=()=>{g.setTransform(DPR,0,0,DPR,0,0);g.fillStyle=dark?'#0b1635':'#87b8e0';g.fillRect(0,0,W,H)};
/* Enter in a text box presses the form's own button; act(name) below handles it */
$('panel').addEventListener('submit',e=>{e.preventDefault();A.init();act(e.target.dataset.go)});
const val=id=>{const e=$(id);return e?e.value:''};
async function copy(text,to){
  let ok=false;try{await navigator.clipboard.writeText(text);ok=true}catch(e){}
  const m=$(to);if(m)m.textContent=ok?'Copied.':'Copying isn’t allowed here. Select the text and copy it by hand.';say(ok?'Copied.':'Copying isn’t allowed here.')}
