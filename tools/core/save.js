/* ---------- saving a file (house rule 5): the same code in every app and game (Kit request 21) ---------- */
/* hand a file to the person: through the host's save box where there is one, otherwise as an ordinary download. True if it went. */
async function saveFile(name,blob,msg){
  let dl=null;
  try{if(window.claude&&typeof window.claude.use==='function')dl=await window.claude.use('downloads')}catch(e){}
  if(dl){
    try{await dl.save({filename:name,data:blob});msg.textContent='Saved '+name+'.';return true}
    catch(e){msg.textContent=e&&e.code==='declined'?'Save cancelled.':'Saving isn’t available here. Open the page in your browser instead.';return false}
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000);msg.textContent='Downloaded '+name+'.';return true;
}
