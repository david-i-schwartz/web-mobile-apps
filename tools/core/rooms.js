/* ---------- rooms: people on their own devices in one game (rooms add-on 1.0.1, Kit requests 7 and 36) ----------
   Grown from Know Your Family 0.1's room layer. A game gets it with "rooms": true (or {"max", "relay"}) in its spec. House rules
   N1 to N7: one device, the host, holds the one true game; the others join with a 5-letter code and send it small messages.
   Nothing is sent until the person has seen ROOMS.notice(what) and the game has called ROOMS.agree().
   Two ways to carry the messages: 'relay' (Manifest's relay, tools/relay/, on Dave's own account) and 'tabs' (between tabs on one
   computer, for trying a room out and for tests; nothing leaves the computer).
   Use: ROOMS.ways -> ['relay','tabs'], the ones that work here; ROOMS.notice(what, way) -> the notice, as HTML; ROOMS.agree();
   ROOMS.host({way, max, on}) opens a room; ROOMS.join(code, {way, on}) joins one; ROOMS.okCode(text) -> the code, or '';
   ROOMS.send(data) from a player goes to the host; ROOMS.send(data, id) or ROOMS.send(data, '*') from the host;
   ROOMS.lock(on) lets no one new in; ROOMS.out(id) sends a player out; ROOMS.leave() (for a host, it closes the room);
   ROOMS.saved() -> {role, code, way} if a reload interrupted a room, and ROOMS.resume(on) goes back to it;
   ROOMS.invite() -> a link with the code after the #; ROOMS.invited() -> the code this page was opened with, or ''.
   on: open(code) you're connected, the first time and again after a drop; msg(data, id) (id for the host only);
   join(id) and away(id), host only: join comes again when a player reconnects, so answer it by sending their view;
   after the host's own connection drops, away comes for everyone first and then join as each one returns, so wait a little before
   counting anyone as gone;
   host(on), players only: the host's device dropped out or came back; lost() the connection dropped and ROOMS is trying again;
   closed(why, words) it's over: words is a sentence to show.
   The game's side: check everything msg gives you (N5, N6), send each player only what they may see, and allow a move to arrive
   twice, because a move sent while the connection drops is sent again. Send as much as you like at once: ROOMS spaces it out (1.0.1). */
const ROOMS=(()=>{
  const LETTERS='BCDFGHJKMNPQRSTVWXZ',N=5,MAX=SPEC.rooms.max,RELAY=SPEC.rooms.relay,SIZE=7000,BEAT=10000,PATIENCE=2*60000;
  const SAVE=KEY+'room';
  const WORDS={4400:'The relay turned that down.',4404:'No room has that code. Check it, and that the room is still open.',4408:'The connection was too slow.',
    4409:'That code is taken.',4410:'The host closed the room.',4411:'This room is open in another tab or window.',4423:'The host isn’t letting anyone new in.',
    4429:'Too many messages at once.',4430:'That room is full.',4431:'The host sent you out of the room.',0:'The relay can’t be reached. You can still play around one device.'};
  let S=null,agreed=false;
  const rid=n=>{const c='abcdefghijkmnpqrstuvwxyz23456789',a=crypto.getRandomValues(new Uint8Array(n));let s='';for(const x of a)s+=c[x%32];return s};
  const newCode=()=>{let s='';while(s.length<N){const x=crypto.getRandomValues(new Uint8Array(1))[0];if(x<247)s+=LETTERS[x%19]}return s};
  const okCode=t=>{const c=String(t==null?'':t).toUpperCase().replace(/[^A-Z]/g,'');return c.length===N&&[...c].every(x=>LETTERS.includes(x))?c:''};
  const ss={get(){try{const o=JSON.parse(sessionStorage.getItem(SAVE));return o&&okCode(o.code)===o.code&&(o.role==='host'||o.role==='player')&&/^[a-z0-9]{32}$/.test(o.key)&&WAYS[o.way]?o:null}catch(e){return null}},
    set(o){try{sessionStorage.setItem(SAVE,JSON.stringify(o))}catch(e){}},del(){try{sessionStorage.removeItem(SAVE)}catch(e){}}};

  /* a way opens one connection: up(frame) for each thing the relay says, down(code) once when it ends.
     It gives back send(object), beat(), and end(). The frames are the relay's own (tools/relay/worker.js). */
  const WAYS={
    relay:{ok:()=>!!RELAY&&typeof WebSocket==='function',where:()=>'our relay at '+RELAY.replace(/^wss?:\/\//,''),
      open(s,up,down){
        let ws,over=false,heard=Date.now(),t=setTimeout(()=>end(0),12000);
        const end=c=>{if(over)return;over=true;clearTimeout(t);try{ws.close()}catch(e){}down(c)};
        try{ws=new WebSocket(RELAY+'/v1/'+s.code)}catch(e){setTimeout(()=>end(0));return{send(){},beat(){},end(){}}}
        ws.onopen=()=>ws.send(JSON.stringify({k:'hello',role:s.role,key:s.key,max:s.max}));
        ws.onmessage=e=>{heard=Date.now();if(over||e.data==='o'||typeof e.data!=='string')return;let p;try{p=JSON.parse(e.data)}catch(x){return}
          if(p&&typeof p==='object'){if(p.k==='ok')clearTimeout(t);up(p)}};
        ws.onclose=e=>end(WORDS[e.code]?e.code:0);ws.onerror=()=>{};
        return{send:o=>{if(!over&&ws.readyState===1)ws.send(JSON.stringify(o))},
          beat:()=>{if(over)return;if(Date.now()-heard>BEAT*2.5)end(0);else if(ws.readyState===1)ws.send('p')},
          end:()=>{over=true;clearTimeout(t);try{ws.close(1000)}catch(e){}}}}},
    /* between tabs, the host's tab does the relay's part. For trying out only: any tab on this computer could listen in */
    tabs:{ok:()=>typeof BroadcastChannel==='function',where:()=>'this browser only, between tabs on this computer. Nothing leaves this computer',
      open(s,up,down){
        const ch=new BroadcastChannel(KEY+'room:'+s.code),me=s.role==='host'?'host':s.key.slice(0,12),T=s.tab||(s.tab={seen:{},out:[],known:[],locked:false});
        let over=false,heard=0;const born=Date.now(),post=(t,p)=>{if(!over)ch.postMessage(JSON.stringify({f:me,t,p}))};
        const end=c=>{if(over)return;over=true;try{ch.close()}catch(e){}down(c)};
        const quiet=()=>{for(const id in T.seen)if(Date.now()-T.seen[id]>BEAT*3.5){delete T.seen[id];up({k:'away',id})}};
        ch.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(x){return}if(over||!m||typeof m!=='object'||!m.p||typeof m.p!=='object'||typeof m.f!=='string')return;const p=m.p,f=m.f;
          if(me!=='host'){if(f!=='host'||(m.t!==me&&m.t!=='*'))return;heard=Date.now();if(p.k==='end')end(+p.c||0);else if(p.k!=='beat')up(p);
            if(p.k==='host'&&p.on===true&&m.t==='*')post('host',{k:'hello'});return}   /* the host's tab reloaded: take the seat again */
          if(f==='host'){if(p.k==='new')post('host',{k:'mine'});else if(p.k==='mine'&&!T.up)end(4409);return}
          if(m.t!=='host')return;
          if(p.k==='hello'){const no=T.out.includes(f)?4431:T.known.includes(f)?0:T.locked?4423:Object.keys(T.seen).length>=s.max?4430:0;if(no)return post(f,{k:'end',c:no});
            if(!T.known.includes(f))T.known.push(f);T.seen[f]=Date.now();post(f,{k:'ok',id:f});post(f,{k:'host',on:true});return up({k:'join',id:f})}
          if(!T.seen[f])return;T.seen[f]=Date.now();
          if(p.k==='m')up({k:'m',f,d:p.d});else if(p.k==='beat')post(f,{k:'beat'});else if(p.k==='bye'){delete T.seen[f];up({k:'away',id:f})}};
        if(me==='host'){if(!T.up)post('host',{k:'new'});setTimeout(()=>{if(over)return;T.up=true;up({k:'ok',id:'host',on:Object.keys(T.seen)});post('*',{k:'host',on:true})},150)}
        else{post('host',{k:'hello'});setTimeout(()=>{if(!heard)end(4404)},3000)}
        return{send:o=>{
            if(me!=='host')return post('host',o);
            if(o.k==='m')post(o.t,{k:'m',d:o.d});else if(o.k==='lock')T.locked=o.on;else if(o.k==='close')post('*',{k:'end',c:4410});
            else if(o.k==='out'){T.out.push(o.t);post(o.t,{k:'end',c:4431});if(T.seen[o.t]){delete T.seen[o.t];up({k:'away',id:o.t})}}
            else if(o.k==='who'){quiet();up({k:'who',on:Object.keys(T.seen)})}},
          beat:()=>{if(over||me==='host')return;if(Date.now()-(heard||born)>BEAT*2.5)end(0);else post('host',{k:'beat'})},
          end:()=>{if(over)return;post(me==='host'?'*':'host',me==='host'?{k:'host',on:false}:{k:'bye'});over=true;setTimeout(()=>ch.close(),50)}}}}};

  /* 1.0.1: the relay cuts off a device that sends too much at once, and a new connection has the least room. So each connection starts with
     START messages, earns more at a steady rate, under the relay's own limits (LIMITS in worker.js), and the rest wait their turn here. */
  const START=4,PACE={host:{per:60,most:200},player:{per:8,most:24}};
  function paced(s,link){
    if(s.way!=='relay')return link;
    const r=PACE[s.role],line=[];let n=START,t=Date.now(),timer=0,over=false;
    const fill=()=>{const now=Date.now();n=Math.min(r.most,n+(now-t)/1000*r.per);t=now};
    const go=()=>{timer=0;if(over)return;fill();while(line.length&&n>=1){n--;link.send(line.shift())}if(line.length)timer=setTimeout(go,Math.ceil((1-n)/r.per*1000)+1)};
    return{beat:link.beat,start(){n=START;t=Date.now()},
      send(o){if(over)return;line.push(o);if(line.length>500)line.shift();if(!timer)go()},
      last(o){clearTimeout(timer);timer=0;go();line.length=0;link.send(o)},   /* what there is room for, then o, at once */
      end(){over=true;clearTimeout(timer);line.length=0;link.end()}}}

  const ways=()=>['relay','tabs'].filter(w=>WAYS[w].ok());
  const tell=(s,h,...a)=>{if(S===s&&typeof s.on[h]==='function')s.on[h](...a)};
  function stop(s){clearInterval(s.timer);clearTimeout(s.again);if(S===s)S=null}
  function finish(s,code){const on=s.on,live=S===s;stop(s);ss.del();if(live&&on.closed)on.closed(code,WORDS[code]||WORDS[0])}
  function connect(s){
    s.up=false;
    s.link=paced(s,WAYS[s.way].open(s,p=>{if(S===s)frame(s,p)},code=>{
      if(S!==s)return;const was=s.up;s.up=false;
      if(code===4409&&s.role==='host'&&!s.was&&s.tries++<5){s.code=newCode();s.tab=null;return connect(s)}   /* someone else has that code: take another */
      if((code&&code!==4408&&code!==4429)||!s.was)return finish(s,code);                       /* told no, or never got in */
      if(was){s.down=Date.now();tell(s,'lost')}
      if(S!==s)return;
      if(Date.now()-s.down>PATIENCE)return finish(s,0);
      s.wait=Math.min(10000,(s.wait||500)*2);s.again=setTimeout(()=>{if(S===s)connect(s)},s.wait*(0.7+Math.random()*0.6));
    }))}
  function frame(s,p){
    if(p.k==='ok'){
      s.up=s.was=true;s.wait=0;if(s.link.start)s.link.start();s.id=String(p.id);ss.set({role:s.role,code:s.code,way:s.way,key:s.key,max:s.max});
      tell(s,'open',s.code);
      if(s.role==='host')present(s,p.on,true);
      for(const o of s.queue.splice(0))s.link.send(o);
    }else if(!s.up)return;
    else if(p.k==='m')tell(s,'msg',p.d,s.role==='host'?String(p.f):undefined);
    else if(s.role==='player'){if(p.k==='host')tell(s,'host',p.on===true)}
    else if(p.k==='join'){s.on1.add(p.id);tell(s,'join',p.id)}
    else if(p.k==='away'){if(s.on1.delete(p.id))tell(s,'away',p.id)}
    else if(p.k==='who')present(s,p.on,false)}
  /* the relay's list of who is connected settles any join or drop-out the host missed */
  function present(s,list,again){
    const now=new Set(Array.isArray(list)?list.map(String):[]);
    for(const id of [...s.on1])if(!now.has(id)){s.on1.delete(id);tell(s,'away',id)}
    for(const id of now)if(again||!s.on1.has(id)){s.on1.add(id);tell(s,'join',id)}}
  function begin(o){
    if(!agreed)throw new Error('Show ROOMS.notice() and call ROOMS.agree() first (house rule N2).');
    if(!WAYS[o.way]||!WAYS[o.way].ok())throw new Error('Rooms can’t work in this browser.');
    if(S)leave();
    const s=S=Object.assign({on:{},on1:new Set(),queue:[],tries:0,was:false,down:0,key:rid(32)},o);
    let n=0;s.timer=setInterval(()=>{if(!s.link)return;s.link.beat();if(s.role==='host'&&s.up&&++n%2===0)s.link.send({k:'who'})},BEAT);
    connect(s)}
  const host=o=>begin({role:'host',way:o.way||ways()[0],code:newCode(),max:clamp(Math.floor(+o.max)||MAX,1,MAX),on:o.on||{}});
  function join(code,o){const c=okCode(code);if(!c)throw new Error('A room code is '+N+' letters.');
    const v=ss.get(),way=o.way||ways()[0];begin(Object.assign({role:'player',way,code:c,on:o.on||{}},v&&v.role==='player'&&v.code===c&&v.way===way?{key:v.key}:{}))}
  const saved=()=>{const v=ss.get();return v&&WAYS[v.way].ok()?{role:v.role,code:v.code,way:v.way}:null};
  function resume(on){const v=ss.get();if(!v)return false;agreed=true;begin({role:v.role,way:v.way,code:v.code,key:v.key,max:clamp(Math.floor(+v.max)||MAX,1,MAX),on:on||{}});return true}
  function send(d,to){
    if(!S)return false;const o=S.role==='host'?{k:'m',t:String(to||'*'),d}:{k:'m',d};
    if(JSON.stringify(o).length>SIZE)throw new Error('That message is too long.');
    if(S.up)S.link.send(o);else if(S.role==='player'){S.queue.push(o);S.queue.splice(0,S.queue.length-20)}   /* a host sends fresh views after a drop instead */
    return S.up}
  function leave(){const s=S;if(!s)return;if(s.up&&s.role==='host')(s.link.last||s.link.send)({k:'close'});stop(s);ss.del();if(s.link)s.link.end()}
  const ctl=o=>{if(S&&S.up&&S.role==='host')S.link.send(o)};
  /* a page that is going away lets go of its connection but keeps its place, so a reload can come back */
  addEventListener('pagehide',()=>{if(S&&S.link)S.link.end()});
  addEventListener('pageshow',e=>{if(e.persisted&&S){S.up=false;connect(S)}});
  const notice=(what,way)=>{const w=way||ways()[0];return!w?'<p>Rooms can’t work in this browser.</p>':
    '<p class="note"><b>What a room sends:</b> '+esc(what)+', to the other devices in the room, through '+esc(WAYS[w].where())+'. '
    +(w==='relay'?'The relay passes them on and keeps none of them. It runs on Cloudflare, which carries the traffic and sees each device’s internet address. ':'')+'No one needs an account, so use a nickname.</p>'};
  const invite=()=>S&&SPEC.homeUrl?SPEC.homeUrl+'#room='+S.code:'';
  const invited=()=>{const m=/[#&]room=([A-Za-z]+)/.exec(location.hash);return m?okCode(m[1]):''};
  return{notice,agree:()=>{agreed=true},host,join,okCode,send,lock:on=>ctl({k:'lock',on:!!on}),out:id=>ctl({k:'out',t:String(id)}),leave,saved,resume,forget:()=>ss.del(),invite,invited,
    get ways(){return ways()},get code(){return S?S.code:''},get role(){return S?S.role:''},get id(){return S?S.id||'':''},get up(){return!!S&&S.up},get here(){return S?[...S.on1]:[]}};
})();
