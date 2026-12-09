/* ---------- project files: the picture, every setting, the edits and the progress in one file, so the work reopens exactly ---------- */
const PROJ_MAX=30e6;
HOOK.load.push(()=>{const nm=store.get(KEY+'name');if(typeof nm==='string')$('projName').value=nm.slice(0,60)});
$('projName').addEventListener('change',()=>store.set(KEY+'name',$('projName').value.trim().slice(0,60)));
function makeProject(){
  const o={app:SPEC.code,version:VERSION,core:SPEC.core,saved:new Date().toISOString(),name:$('projName').value.trim().slice(0,60)||SPEC.code+' project',settings:st};
  if(HAS.edit)o.edits=E;
  if(HAS.picture)o.image=srcUrl||null;
  if(HAS.progress&&shown())o.progress={W:pattern.W,H:pattern.H,keys:[...prog]};
  if(APP.projectOut)o.data=APP.projectOut();
  return JSON.stringify(o);
}
$('projSave').addEventListener('click',()=>saveFile(fileBase()+SPEC.ext,new Blob([makeProject()],{type:'application/json'}),$('projMsg')));
$('projIn').addEventListener('change',e=>{
  const f=e.target.files&&e.target.files[0];e.target.value='';if(!f)return;
  if(f.size>PROJ_MAX){txt('projMsg','That file is too big to be a '+SPEC.code+' project.');return}
  const rd=new FileReader();rd.onload=()=>openProject(String(rd.result));rd.onerror=()=>txt('projMsg','That file could not be read.');rd.readAsText(f);
});
/* Core 1.7.1 (Manifest 1.10.4, ARL round 1, F3): every part of the file is read, tidied and checked, and its picture decoded
   into temporary state, before anything is put in place. Only then do the app's own data, the settings, edits, progress,
   name and picture all change together, and only then does it say "Opened". A file that fails leaves the work on screen
   and in storage exactly as it was, and says why. A late result from an earlier open or picture is dropped. */
function openProject(text){
  const no=m=>{txt('projMsg',m);reveal($('projMsg'));say(m)},notOurs='That file isn’t a '+SPEC.code+' project.';
  let o;try{o=JSON.parse(text)}catch(e){no(notOurs);return}
  if(!o||typeof o!=='object'||Array.isArray(o)||![SPEC.code,...(SPEC.oldCodes||[])].includes(o.app)){no(notOurs);return}
  const ns=tidy(o.settings),nE=HAS.edit?tidyEdits(o.edits):null;
  let nP=null;
  if(HAS.progress){const P=o.progress;nP=P&&Number.isInteger(P.W)&&Number.isInteger(P.H)&&Array.isArray(P.keys)?{W:P.W,H:P.H,keys:P.keys.filter(k=>typeof k==='string'&&/^\d{1,4},\d{1,4}$/.test(k)).slice(0,200000)}:null}
  const name=typeof o.name==='string'?o.name.slice(0,60):'';
  let image=null;
  if(HAS.picture&&o.image!=null){   /* no picture is null (a project saved before one was chosen); anything else must be a picture */
    if(typeof o.image!=='string'||!/^data:image\/(png|jpeg|webp|gif);base64,/.test(o.image)){no('The picture in that project is damaged, so the project wasn’t opened. Your work is as it was.');return}
    image=o.image;
  }
  const seq=HAS.picture?++loadSeq:0;
  const commit=pic=>{
    if(HAS.picture&&seq!==loadSeq)return;
    if(APP.projectIn){try{APP.projectIn(o.data)}catch(e){no('The app’s own part of that project couldn’t be read, so the project wasn’t opened.');return}}
    st=ns;saveSettings();
    if(HAS.edit){E=nE;undoStack=[];redoStack=[];saveEdits()}
    if(HAS.progress){pendingProg=nP;progKey=''}
    $('projName').value=name;store.set(KEY+'name',name);
    txt('projMsg','Opened “'+(name||'the project')+'”.');say('Project opened.');
    if(HAS.picture){if(pic){useImage(pic,false);return}srcImg=null;imgCv=null;srcUrl='';store.del(KEY+'img')}
    rebuild();
  };
  if(!image){commit(null);return}
  txt('projMsg','Opening the project…');
  decodeImage(image,commit,()=>{if(seq===loadSeq)no('The picture in that project couldn’t be read, so the project wasn’t opened. Your work is as it was.')});
}
