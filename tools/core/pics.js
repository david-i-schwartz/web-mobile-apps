/* ---------- pics: picture instructions (picture part 1.0, Kit request 33) ----------
   How to Play and ? help shown as pictures instead of text. An app or game gives a list of pictures; this part lays them out,
   labels them for screen readers, and keeps the full text one tap away under In Words. It uses nothing else on the page, so an app
   that Manifest didn't make can carry this file and pics.css too.
   One picture: {cap, alt, show} or {cap, alt, draw}
     cap    two to five words shown with it: 'Hop over.'
     alt    the whole instruction as a sentence, for screen readers: 'Press Jump to hop over logs.' (needed: without it the console shows an error)
     show   the app's own pieces, drawn as markup: a list of steps with an arrow between them; a step that is a list sits side by side.
            show: [[PICS.field('milk, eggs'), PICS.btn('Add')], PICS.list('milk', 'eggs')]
     draw   (c, w, h, k) => paint it on a canvas w by h (160 x 112, or 320 x 200 on cards); k has ready-made pieces (below).
            In a game, c is the game's own context, so the game's own drawing functions work as they are.
   A game sets GAME.pics = () => [pictures] and keeps its text in GAME.how; the core shows the pictures in How to Play and on the pause
   screen. GAME.picsAs = 'cards' or 'screen' picks the layout (up to six share one screen, more become cards). GAME.keyNames =
   {J: 'Space'} says which key does what a touch button does.
   An app calls PICS.help('t-list', [pictures]) once for each ? help box: the box's own text folds up under In Words.
   Anywhere else: PICS.show(pictures, 'rows' | 'screen' | 'cards') and PICS.words(html) return markup. */
const PICS=(()=>{
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let n=0,sets=[],due=0;
  const TILE=[160,112],CARD=[320,200],SHARP=3;
  /* the device and the canvas a picture is drawn for; a game fills these in at the end of this file */
  const host={mode:()=>matchMedia('(pointer: coarse)').matches?'pad':'keys',button:()=>null,onArt:null,
    say:t=>{const l=document.getElementById('live')||document.getElementById('sr');if(l){l.textContent='';l.textContent=t}}};

  /* ----- icons: 24 x 24 line drawings made for this part ----- */
  const I={
    go:'M3 12h17M13 5l7 7-7 7',back:'M21 12H4M11 5l-7 7 7 7',up:'M12 21V4M5 11l7-7 7 7',down:'M12 3v17M5 13l7 7 7-7',
    check:'M4 13l5 5L20 6',x:'M5 5l14 14M19 5L5 19',plus:'M12 4v16M4 12h16',minus:'M4 12h16',
    search:'M10.500 4a6.500 6.500 0 1 0 0 13a6.500 6.500 0 1 0 0-13M15.500 15.500L21 21',pencil:'M4 20l1-5L16 4l4 4L9 19zM13.500 6.500l4 4',
    trash:'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',save:'M12 3v12M7 10l5 5 5-5M4 16v4h16v-4',open:'M3 19V5h6l2 3h10v11z',
    share:'M12 15V3M7 7l5-4 5 4M5 12v8h14v-8',print:'M7 9V3h10v6M7 17H4V9h16v8h-3M7 14h10v7H7z',copy:'M8 8h12v13H8zM16 8V3H4v13h4',paste:'M8 5H5v16h14V5h-3M8 3h8v4H8zM9 12h6M9 16h6',
    undo:'M8 4L3 9l5 5M3 9h11a6 6 0 0 1 0 12h-4',redo:'M16 4l5 5-5 5M21 9H10a6 6 0 0 0 0 12h4',refresh:'M20 5v5h-5M20 10a8 8 0 1 0 0 5',
    gear:'M12 8.500a3.500 3.500 0 1 0 0 7a3.500 3.500 0 1 0 0-7M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.700 2.700M16.300 16.300L19 19M19 5l-2.700 2.700M7.700 16.300L5 19',
    photo:'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5M15.500 8.500h.01',camera:'M3 7h4l2-3h6l2 3h4v13H3zM12 10a3.500 3.500 0 1 0 0 7a3.500 3.500 0 1 0 0-7',
    phone:'M7 2h10v20H7zM11 19h2',computer:'M3 4h18v12H3zM9 20h6M12 16v4',mic:'M9 4a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4',
    sound:'M3 9v6h4l5 4V5L7 9zM16 9a4 4 0 0 1 0 6M18.500 6a8 8 0 0 1 0 12',quiet:'M3 9v6h4l5 4V5L7 9zM16 9l5 6M21 9l-5 6',play:'M7 4l13 8-13 8z',pause:'M8 4v16M16 4v16',stop:'M6 6h12v12H6z',music:'M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3M20 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3',
    person:'M12 3a4.500 4.500 0 1 0 0 9a4.500 4.500 0 1 0 0-9M3.500 21a8.500 7 0 0 1 17 0',people:'M8 4a3.500 3.500 0 1 0 0 7a3.500 3.500 0 1 0 0-7M1.500 20a6.500 6 0 0 1 13 0M16 4.500a3.500 3.500 0 0 1 0 6.500M17.500 14.500a6.500 6 0 0 1 5 5.500',
    clock:'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7v5l4 2',calendar:'M3 5h18v16H3zM3 10h18M8 2v5M16 2v5',mail:'M3 5h18v14H3zM3 6l9 7 9-7',link:'M10 14a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l1-1',
    page:'M5 2h9l5 5v15H5zM14 2v5h5M8 12h8M8 16h8',list:'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01',grid:'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18',lock:'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
    star:'M12 3l2.800 5.900 6.400.8-4.700 4.500 1.200 6.400L12 17.500l-5.700 3.100 1.200-6.400L2.800 9.700l6.400-.8z',heart:'M12 20.500C5 15.500 2.500 12 2.500 8.500a4.700 4.700 0 0 1 9.500-1.500 4.700 4.700 0 0 1 9.500 1.500c0 3.500-2.500 7-9.500 12z',pin:'M12 22c-5-6-7-9-7-12a7 7 0 0 1 14 0c0 3-2 6-7 12M12 7.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 1 0 0-5',
    eye:'M1.500 12S5.500 5 12 5s10.500 7 10.500 7-4 7-10.500 7S1.500 12 1.500 12M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6',bulb:'M8.500 16a7 7 0 1 1 7 0v2h-7zM10 21.500h4',flag:'M5 22V3h14l-3 5 3 5H5',money:'M2 6h20v12H2zM12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M5.500 12h.01M18.500 12h.01',chart:'M3 3v18h18M8 17v-6M13 17V7M18 17v-9',
    move:'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',swap:'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4',dice:'M4 4h16v16H4zM8.500 8.500h.01M15.500 15.500h.01M12 12h.01M15.500 8.500h.01M8.500 15.500h.01',
    talk:'M3 4h18v12H11l-5 5v-5H3z',warn:'M12 3l10 18H2zM12 9.500v5M12 17.800h.01',crop:'M6 2v16h16M2 6h16v16',drop:'M12 2.500c4 5 6.500 8 6.500 11.500a6.500 6.500 0 0 1-13 0c0-3.500 2.500-6.500 6.500-11.500',brush:'M20 3L10 13M8 13c-3 0-4 2-4 4 0 1.500-1 2.500-2 3 5 1.500 9-1 9-4z',
    finger:'M9 22c-1.500-3-4.500-5.500-4.500-7.500 0-1.500 2-2 3.500 0V4.500a1.800 1.800 0 0 1 3.600 0V11c0-1.500 3-1.500 3 .3 0-1.500 2.700-1.300 2.700.5 0-1.200 2.200-1 2.200.8V17c0 2-1 3.500-1.500 5z'};
  const icon=(name,size)=>'<svg class="pk-i" width="'+(size||24)+'" height="'+(size||24)+'" viewBox="0 0 24 24" aria-hidden="true"><path d="'+(I[name]||I.star)+'" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /* ----- pieces for show: plain text is escaped, so words from the app are safe; every piece returns markup ----- */
  const sp=(cls,inner)=>'<span class="'+cls+'">'+inner+'</span>';
  const inner=x=>Array.isArray(x)?x.map(inner).join(''):String(x);
  const text=t=>sp('pk-t',esc(t));
  const field=t=>sp('pk-f',esc(t)+'<i class="pk-cur"></i>');                         /* a text box with words in it */
  const btn=t=>sp('pk-b1',/^<svg/.test(t)?t:esc(t));                                /* the app's main button */
  const soft=t=>sp('pk-b2',/^<svg/.test(t)?t:esc(t));                               /* its other buttons */
  const chip=(t,ic)=>sp('pk-ch',(ic?icon(ic,16):'')+esc(t));
  const tap=x=>sp('pk-tap',inner(x));                                               /* a ring round the thing to tap */
  const gone=t=>sp('pk-t pk-gone',esc(t));                                            /* crossed out */
  const row=(t,on,cross)=>sp('pk-row2','<i class="pk-ck'+(on?' on':'')+'">'+(on?icon('check',13):'')+'</i>'+(cross?gone(t):text(t)));
  const list=(...a)=>sp('pk-li',a.map(t=>t&&typeof t==='object'?row(t.done||t.on,true,!!t.done):row(t)).join(''));     /* list('milk', {done: 'eggs'}, {on: 'tea'}): done is ticked and crossed out, on is only ticked */
  const stack=(...a)=>sp('pk-li',a.map(x=>sp('pk-row2',inner(x))).join(''));          /* any pieces, one under the other */
  const key=t=>sp('pk-key',esc(t));
  const bubble=t=>sp('pk-say',/^<svg/.test(t)?t:esc(t));                               /* a speech bubble */
  const color=(...a)=>sp('pk-cols',a.map(h=>'<i style="background:'+esc(h)+'"></i>').join(''));
  const slide=p=>sp('pk-sl','<i style="left:'+Math.max(0,Math.min(100,+p||0))+'%"></i>');
  const toggle=on=>sp('pk-tg'+(on?' on':''),'<i></i>');
  const page=t=>sp('pk-pg',(t?'<b>'+esc(t)+'</b>':'')+'<i></i><i></i><i></i>');     /* a finished page or file */
  const cells=(...rows)=>sp('pk-gr',rows.map(r=>sp('pk-grr',r.map(h=>h?'<i style="background:'+esc(h)+'"></i>':'<i class="pk-no"></i>').join(''))).join(''));    /* a small grid of colours; '' is an empty cell */
  const steps=a=>a.map(s=>sp('pk-st',inner(s))).join(sp('pk-to',icon('go',20)));

  /* ----- one picture, and the three layouts ----- */
  function pic(p,set,i,size){
    if(!p.alt){console.error('PICS: the picture "'+p.cap+'" needs an alt sentence for screen readers.')}
    const say=esc(p.alt||p.cap),cap='<figcaption aria-hidden="true">'+esc(p.cap)+'</figcaption>';
    if(p.draw)return'<figure class="pk-pic"><canvas data-pic="'+set+'-'+i+'" width="'+size[0]*SHARP+'" height="'+size[1]*SHARP+'" role="img" aria-label="'+say+'"></canvas>'+cap+'</figure>';
    return'<figure class="pk-pic pk-row1">'+cap+'<div class="pk-v" role="img" aria-label="'+say+'"><div class="pk-vi" aria-hidden="true">'+steps(p.show||[])+'</div></div></figure>';
  }
  function show(list,as){
    if(typeof list==='function')list=list();
    as=as||(list.every(p=>!p.draw)?'rows':list.length>6?'cards':'screen');
    const id='p'+(++n),size=as==='cards'?CARD:TILE;
    sets.push({id,list,size});soon();
    const all=list.map((p,i)=>pic(p,id,i,size)).join('');
    if(as!=='cards')return'<div class="pk pk-'+as+'">'+all+'</div>';
    return'<div class="pk pk-deck"><div class="pk-strip" tabindex="0" role="group" aria-label="Picture instructions, '+list.length+' cards">'+all+'</div><div class="pk-flip"><button class="pk-arr" type="button" data-pflip="-1" aria-label="Last picture">'+icon('back',26)
      +'</button><span class="pk-dots" aria-hidden="true">'+list.map((p,i)=>'<i'+(i?'':' class="on"')+'></i>').join('')+'</span><button class="pk-arr" type="button" data-pflip="1" aria-label="Next picture">'+icon('go',26)+'</button></div></div>';
  }
  const words=h=>h?'<details class="pk-words"><summary>In Words</summary><div>'+h+'</div></details>':'';
  /* a ? help box: the pictures go first, and the text it already has folds up under In Words */
  function help(id,list,as){
    const el=typeof id==='string'?document.getElementById(id):id;if(!el||el.querySelector('.pk'))return;
    const had=[...el.childNodes],some=el.textContent.trim();
    el.insertAdjacentHTML('beforeend',show(list,as)+(some?words(' '):''));
    if(some){const d=el.querySelector('.pk-words>div');had.forEach(x=>d.appendChild(x))}
  }

  /* ----- drawing the canvas pictures: after they are on the page, and again when the controls or the colours change ----- */
  function soon(){if(!due)due=setTimeout(()=>{due=0;paint()},0)}
  function paint(){
    const all=[...document.querySelectorAll('canvas[data-pic]')];
    all.forEach(cv=>{const[a,i]=cv.dataset.pic.split('-'),s=sets.find(s=>s.id===a);if(!s)return;
      const[w,h]=s.size,x=cv.getContext('2d'),f=s.list[+i].draw;
      const draw=c=>f(c,w,h,kit(c));
      if(host.onArt)host.onArt(x,cv,w,h,draw);else{x.setTransform(SHARP,0,0,SHARP,0,0);x.clearRect(0,0,w,h);x.save();draw(x);x.restore()}});
    if(sets.length>40){const live=new Set(all.map(c=>c.dataset.pic.split('-')[0]));sets=sets.filter((s,i)=>live.has(s.id)||i>sets.length-9)}
  }
  new MutationObserver(()=>{if(sets.length)soon()}).observe(document.body,{attributes:true,attributeFilter:['class','data-ctl']});
  new MutationObserver(()=>{if(sets.length)soon()}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>{if(sets.length)soon()});
  const at=st=>Math.round(st.scrollLeft/Math.max(1,st.clientWidth));
  document.addEventListener('click',e=>{
    const b=e.target.closest&&e.target.closest('[data-pflip]');if(!b)return;
    const st=b.closest('.pk-deck').querySelector('.pk-strip'),len=st.children.length,k=(at(st)+(+b.dataset.pflip)+len)%len;
    st.scrollTo({left:k*st.clientWidth,behavior:calm?'auto':'smooth'});
    host.say(st.children[k].querySelector('[role=img]').getAttribute('aria-label'))});
  document.addEventListener('scroll',e=>{const st=e.target;if(!st.classList||!st.classList.contains('pk-strip'))return;const k=at(st);
    st.parentNode.querySelectorAll('.pk-dots i').forEach((d,i)=>d.className=i===k?'on':'')},true);

  /* ----- k: ready-made pieces for draw, on the same canvas; x, y is each piece's middle ----- */
  const INK='#2b1d12';
  function kit(c){
    const rr=(x,y,w,h,r)=>{r=Math.max(0,Math.min(r,w/2,h/2));c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()};
    const paintIt=(fill,line,lw)=>{c.lineJoin='round';if(fill){c.fillStyle=fill;c.fill()}if(line){c.lineWidth=lw||2;c.strokeStyle=line;c.stroke()}};
    const box=(x,y,w,h,r,fill,line,lw)=>{rr(x-w/2,y-h/2,w,h,r||0);paintIt(fill,line,lw)};
    const circ=(x,y,r,fill,line,lw)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);paintIt(fill,line,lw)};
    const line=(pts,col,lw)=>{c.beginPath();pts.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.lineCap=c.lineJoin='round';c.strokeStyle=col||INK;c.lineWidth=lw||2;c.stroke()};
    const poly=(pts,fill,ln,lw)=>{c.beginPath();pts.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.closePath();paintIt(fill,ln,lw)};
    /* words that always fit: size shrinks until they are no wider than max */
    const word=(t,x,y,size,col,edge,max)=>{t=String(t);c.textAlign='center';c.textBaseline='middle';const set=()=>{c.font='900 '+size+'px ui-rounded,system-ui,sans-serif'};set();
      while(max&&size>7&&c.measureText(t).width>max){size-=0.5;set()}
      if(edge){c.lineJoin='round';c.lineWidth=Math.max(2,size/4);c.strokeStyle=edge;c.strokeText(t,x,y)}c.fillStyle=col||INK;c.fillText(t,x,y)};
    const ico=(name,x,y,size,col,lw)=>{c.save();c.translate(x-size/2,y-size/2);c.scale(size/24,size/24);c.lineCap=c.lineJoin='round';c.strokeStyle=col||INK;c.lineWidth=lw||2.4;c.stroke(new Path2D(I[name]||I.star));c.restore()};
    /* a pointing finger whose tip is at x, y */
    const finger=(x,y,s)=>{c.save();c.translate(x,y);c.rotate(-0.25);c.scale(s||1,s||1);c.translate(0,7);c.beginPath();c.moveTo(-9,30);c.lineTo(-9,2);c.arc(0,2,9,Math.PI,0);c.lineTo(9,24);c.quadraticCurveTo(28,24,28,42);c.quadraticCurveTo(28,64,6,64);c.quadraticCurveTo(-18,64,-24,44);c.quadraticCurveTo(-24,34,-9,36);c.closePath();paintIt('#ffd8a8',INK,4);c.restore()};
    const cap=(t,x,y,w)=>{w=w||(String(t).length>2?14+String(t).length*8:28);box(x,y+2,w,27,6,'#8b8f98','#2b2f36',1.6);box(x,y-1,w,25,6,'#fff','#2b2f36',1.6);word(t,x,y-0.500,13,'#1f2328',null,w-6)};
    /* a dashed path from a, bending towards b, to c, with an arrowhead */
    const path=(ax,ay,bx,by,cx,cy,col)=>{const a=Math.atan2(cy-by,cx-bx);for(const[ink,w]of[['rgba(20,20,20,.75)',7],[col||'#fff',3.6]]){c.strokeStyle=c.fillStyle=ink;c.lineWidth=w;c.lineCap=c.lineJoin='round';c.setLineDash([7,8]);c.beginPath();c.moveTo(ax,ay);c.quadraticCurveTo(bx,by,cx,cy);c.stroke();c.setLineDash([]);
      c.beginPath();c.moveTo(cx+Math.cos(a)*9,cy+Math.sin(a)*9);c.lineTo(cx+Math.cos(a+2.3)*9,cy+Math.sin(a+2.3)*9);c.lineTo(cx+Math.cos(a-2.3)*9,cy+Math.sin(a-2.3)*9);c.closePath();if(w>5){c.lineWidth=4;c.stroke()}c.fill()}};
    /* a fat arrow: this, then that */
    const then=(x,y,s,col)=>{c.save();c.translate(x,y);c.scale(s||1,s||1);poly([[-14,-6],[0,-6],[0,-15],[17,0],[0,15],[0,6],[-14,6]],col||'#ffd43b',INK,2.6);c.restore()};
    /* the control to press, as it looks on this device: a key, a round button, or a button from the bar */
    const press=(id,x,y,s)=>{const b=host.button(id)||{label:id,key:id},m=host.mode();c.save();c.translate(x,y);c.scale(s||1,s||1);
      if(m==='keys')cap(b.key,0,0);
      else if(m==='stick'){circ(0,0,21,b.bg||'#fff',INK,1.6);circ(0,0,19,null,'#fff',2);word(b.label,0,1,12,b.ink||INK,null,33)}
      else{box(0,0,82,29,8,b.bg||'#fffaf0',b.edge||INK,2);word(b.label,0,1,14,b.ink||INK,null,74)}
      c.restore()};
    /* moving: which is any of l, r, u, d, in the way this device moves. ids names the bar's own buttons for them: {l: 'L', r: 'R'} */
    const move=(which,x,y,s,ids)=>{const m=host.mode(),D={l:['←',-1,0],r:['→',1,0],u:['↑',0,-1],d:['↓',0,1]},on=[...which].filter(d=>D[d]);c.save();c.translate(x,y);c.scale(s||1,s||1);
      const tip=(px,py,dx,dy,r,col)=>poly([[px+dx*r,py+dy*r],[px-dx*r*0.7-dy*r*0.9,py-dy*r*0.7-dx*r*0.9],[px-dx*r*0.7+dy*r*0.9,py-dy*r*0.7+dx*r*0.9]],col);
      if(m==='stick'){circ(0,0,20,'rgba(255,255,255,.4)',INK,1.6);circ(0,0,18.500,null,'#fff',2);const one=on.length===1?D[on[0]]:[0,0,0];circ(one[1]*8,one[2]*8,9,'#fff',INK,1.6);
        for(const d of on)for(const[r,col]of[[8,INK],[5.500,'#fff']])tip(D[d][1]*29,D[d][2]*29,D[d][1],D[d][2],r,col)}
      else{const flat=on.filter(d=>D[d][1]),tall=on.filter(d=>D[d][2]),put=(d,px,py)=>{const b=m==='pad'?host.button(ids&&ids[d])||{}:null;
          if(b){box(px,py,40,28,8,b.bg||'#fffaf0',b.edge||INK,2);tip(px,py,D[d][1],D[d][2],7,b.ink||INK)}
          else{box(px,py+2,28,27,6,'#8b8f98','#2b2f36',1.6);box(px,py-1,28,25,6,'#fff','#2b2f36',1.6);tip(px,py-1,D[d][1],D[d][2],6,'#1f2328')}},step=m==='pad'?46:32;
        const mid=flat.length&&tall.length?step:0;
        flat.forEach((d,i)=>put(d,mid?D[d][1]*step:(i-(flat.length-1)/2)*step,mid&&tall.length>1?15:mid?15:0));
        tall.forEach((d,i)=>put(d,mid?0:(i-(tall.length-1)/2)*step,mid?(d==='u'?-15:15):0))}
      c.restore()};
    return{c,ink:INK,rr,box,circ,line,poly,word,icon:ico,finger,key:cap,path,then,press,move,mode:host.mode()};
  }

  /* ----- in a game: this device's controls, and the game's own canvas to draw on ----- */
  if(typeof GAME!=='undefined'&&typeof touchUI!=='undefined'){
    const C=SPEC.controls||{},look={};
    for(const b of[...(C.pad?C.pad.rows.flat():[]),...(C.buttons||[])])look[b.id]=look[b.id]||{label:b.label};
    host.mode=()=>!touchUI?'keys':ctl==='stick'?'stick':'pad';
    host.button=id=>{if(!id)return null;const m=host.mode(),el=document.getElementById((m==='pad'?'p':'b')+id)||document.getElementById('b'+id)||document.getElementById('p'+id);
      const s=el?getComputedStyle(el):null,L=[...(m==='pad'&&C.pad?C.pad.rows.flat():[]),...(C.buttons||[])].find(b=>b.id===id)||look[id]||{label:id};
      return{label:L.label,key:(GAME.keyNames||{})[id]||id,bg:s&&s.backgroundColor,ink:s&&s.color,edge:s&&m==='pad'?s.borderTopColor:null}};
    /* draw on the game's own canvas, copy the result, and let the game draw its next frame over it. Its context is the one the
       game's drawing functions already use. */
    const art=cv.getContext('2d');
    if(art)host.onArt=(x,out,w,h,draw)=>{
      const s=Math.min(SHARP,cv.width/w,cv.height/h),W1=Math.round(w*s),H1=Math.round(h*s);if(!(W1>0&&H1>0))return;
      /* what the game had there goes back afterwards, and chance is fenced off, so a picture never changes the game or a seeded test */
      const keep=document.createElement('canvas');keep.width=W1;keep.height=H1;keep.getContext('2d').drawImage(cv,0,0,W1,H1,0,0,W1,H1);
      const r0=clockRand,m0=Math.random;clockRand=clockGen(7);Math.random=clockGen(7);
      art.save();try{art.setTransform(s,0,0,s,0,0);art.globalAlpha=1;art.globalCompositeOperation='source-over';art.shadowBlur=0;art.shadowColor='transparent';art.filter='none';art.setLineDash([]);
        art.beginPath();art.rect(0,0,w,h);art.clip();art.clearRect(0,0,w,h);draw(art);
        x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,out.width,out.height);x.drawImage(cv,0,0,W1,H1,0,0,out.width,out.height)}
      finally{art.restore();clockRand=r0;Math.random=m0;
        art.save();art.setTransform(1,0,0,1,0,0);art.globalAlpha=1;art.filter='none';art.shadowColor='transparent';art.globalCompositeOperation='copy';art.beginPath();art.rect(0,0,W1,H1);art.clip();art.drawImage(keep,0,0);art.restore()}};
  }
  return{show,words,help,paint,kit,icon,icons:Object.keys(I),host,text,field,btn,soft,chip,tap,gone,list,stack,key,say:bubble,color,slide,toggle,page,cells};
})();
