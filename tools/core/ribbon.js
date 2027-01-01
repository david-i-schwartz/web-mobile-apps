/* ---------- the ribbon: one bar at the top of every page of a site (1.18) ----------
   The site build (web.js, ribbon()) writes the bar into the front page, the category pages and every app and game, whoever made
   them; this script runs its Share button and fits the bar to a page it didn't make. It isn't part of an app's own file.
   Share sends the page's public address, name and one-line description, all fixed when the site is built. It never reads the address
   bar: a page's address can carry private things after ? or # (a family key, an invite). A page with no public address has no Share.
   On a phone or tablet Share opens the device's own share sheet (Messages, Gmail and so on). On a computer, or where there is no
   share sheet, a small panel offers Copy Link, Email and, on a phone, Text Message.
   1.28.2: in a browser on an iPhone or iPad, Share opens the panel first, with Send This Link (the share sheet) and a line that leads to
   the Home Screen steps, because the sheet a page opens has no Add to Home Screen. Opened from the Home Screen, it goes straight to the sheet. */
function siteRibbon(){
  const d=document,bar=d.getElementById('ribbon');if(!bar)return;
  /* an app's own page can have padding or a width limit: stretch the bar across the screen anyway */
  if(bar.classList.contains('in-app')&&!bar.classList.contains('in-game')){
    const fit=()=>{bar.style.margin=bar.style.width='';const w=d.documentElement.clientWidth,r=bar.getBoundingClientRect(),cs=getComputedStyle(d.body),top=(parseFloat(cs.paddingTop)||0)+(parseFloat(cs.marginTop)||0);
      if(Math.abs(r.left)>0.5||Math.abs(r.width-w)>0.5){bar.style.width=w+'px';bar.style.marginLeft=-r.left+'px'}
      if(top>0){bar.style.marginTop=-top+'px';bar.style.marginBottom=top+'px'}};
    fit();window.addEventListener('resize',fit);window.addEventListener('load',fit);   /* the page below isn't drawn yet the first time */
  }
  const btn=bar.querySelector('[data-share]'),box=d.getElementById('ribbon-share');if(!btn||!box)return;
  const url=btn.dataset.url,title=btn.dataset.title,text=btn.dataset.text,msg=box.querySelector('[role=status]'),q=encodeURIComponent;
  const phone=(()=>{try{return matchMedia('(pointer:coarse)').matches}catch(x){return false}})();
  const ua=navigator.userAgent||'',hs=box.querySelector('.rb-hs'),send=box.querySelector('[data-by=send]');
  let home=navigator.standalone===true;try{home=home||matchMedia('(display-mode: standalone)').matches}catch(x){}
  const steps=!!hs&&!home&&(/iPad|iPhone|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1));
  const open=on=>{box.hidden=!on;btn.setAttribute('aria-expanded',on);if(on){msg.textContent='';box.querySelector('button:not([hidden]),a:not([hidden])').focus()}};
  const body=(text?text+'\n\n':'')+url;
  box.querySelector('[data-by=email]').href='mailto:?subject='+q(title)+'&body='+q(body);
  const sms=box.querySelector('[data-by=text]');sms.href='sms:?&body='+q(title+'\n'+url);sms.hidden=!phone;
  const sheet=async()=>{try{await navigator.share({title,text:text||title,url});return true}catch(e){return!!e&&e.name==='AbortError'}};
  if(steps){hs.hidden=false;
    if(navigator.share){send.hidden=false;box.querySelector('[data-by=email]').hidden=sms.hidden=true;   /* the sheet has both */
      send.addEventListener('click',async()=>{if(await sheet())open(false);else msg.textContent='That didn’t open. Use Copy Link instead.'})}}
  btn.addEventListener('click',async()=>{
    if(!box.hidden){open(false);return}
    if(!steps&&phone&&navigator.share&&await sheet())return;
    open(true);
  });
  box.querySelector('[data-by=copy]').addEventListener('click',async()=>{
    try{await navigator.clipboard.writeText(url);msg.textContent='Link copied. Paste it into an email or a text.'}
    catch(x){const f=box.querySelector('input');f.focus();f.select();msg.textContent='Copy the link in the box above.'}
  });
  box.querySelector('[data-by=close]').addEventListener('click',()=>{open(false);btn.focus()});
  /* keys typed here are for the panel, not for a game underneath */
  bar.addEventListener('keydown',e=>{if(e.key==='Escape'&&!box.hidden){open(false);btn.focus()}e.stopPropagation()});
  d.addEventListener('pointerdown',e=>{if(!box.hidden&&!bar.contains(e.target))open(false)});
}
