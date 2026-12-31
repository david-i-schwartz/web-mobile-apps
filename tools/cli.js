#!/usr/bin/env node
/* Manifest (formerly HTML App Generator) from the command line, for Claude or any other AI (or a person) working on a computer.
     node cli.js new spec.json app.html             make an app from a spec
     node cli.js presets                            list the setups a new app or game can start from (1.27)
     node cli.js new --preset live game.html        make an app or game from one of them
     node cli.js presets live                       print that one's spec, to change and use with new
     node cli.js upgrade old-app.html app.html      remake an app on this core, keeping its spec and APP regions
     node cli.js upgrade old-app.html app.html spec.json   the same, with a new spec
     node cli.js spec app.html                      print the spec inside an app
     node cli.js brief spec.json|app.html           print the build brief to hand to an AI
     node cli.js test-brief spec.json|app.html      print the test brief for an independent reviewer (a different AI)
     node cli.js web app.html folder [--code FIG --name "..." --accent #0E7C7B --url https://...]
                                                    make a web folder for hosting: index.html, Home Screen icons, offline helper
     node cli.js logo CODE #0E7C7B                  1.28: print the CSS that puts an app's logo beside its title, for an app
                                                    this kit didn't make (kit apps have it already)
     node cli.js site site.json folder              make a whole site: a front page plus a web folder for each app in site.json
                                                    (with "sections" in site.json and a "section" on each app, the front page groups them;
                                                    1.12: with "categories" and a "category" on each app, it shows category tiles, each opening a hub page;
                                                    1.16: an entry with "link", "code" and "name" and no "file" lists an app that lives on another site,
                                                    and "parent": {"short", "url"} puts a ‹ link at the top of the front page, back to the site it belongs to; "credits": a list of lines, adds to Credits in the bar, and "contact": {"name", "url"} is a link there;
                                                    1.23: "offline": true saves the whole site on the device from one visit (sw.js at the top); {"also": [{"name", "url"}]} saves other sites
                                                    on the same address too, and "offline": false on an app leaves it out;
                                                    1.24: "oldCodes": ["MOL"] on an app names the codes it had before, so copies saved under them are cleared) */
const fs=require('fs'),path=require('path'),zlib=require('zlib'),crypto=require('crypto'),G=require('./generate.js'),W=require('./web.js');
const here=__dirname,files={};
for(const f of G.coreFiles)files[f]=fs.readFileSync(path.join(here,f),'utf8');
const [cmd,a,b,c]=process.argv.slice(2);
const read=f=>{try{return fs.readFileSync(f,'utf8')}catch(e){fail(`Can't read ${f}: ${e.code==='ENOENT'?'there is no such file':e.message}.`)}};
/* 1.10.4: a spec file must be JSON holding a set of settings; anything else stops with a plain message, never a default app (ARL round 1, F1) */
function specFrom(f){
  if(f.endsWith('.html')){const r=G.readApp(read(f));if(r.error)fail(r.error);return r.spec}
  let s;try{s=JSON.parse(read(f))}catch(e){fail(`${f} isn't a spec file: it isn't valid JSON (${e.message}).`)}
  if(!s||typeof s!=='object'||Array.isArray(s))fail(`${f} isn't a spec file: a spec is a set of settings in braces, { }.`);
  return s;
}
function fail(m){console.error(m);process.exit(1)}
function write(out,r){fs.writeFileSync(out,r.html);for(const n of r.notes)console.error('Note: '+n);
  console.log(`Made ${out}: ${r.spec.code}: ${r.spec.name} ${r.spec.version} (${r.spec.kind==="game"?"game core":"core"} ${r.spec.core}), ${(r.html.length/1024).toFixed(0)} KB.`)}
function flags(args){const o={};for(let i=0;i<args.length;i+=2){const k=(args[i]||'').replace(/^--/,'');if(k)o[k]=args[i+1]}return o}
/* one app's web folder on disk; icons are drawn as PNG */
function writeWeb(html,out,given){
  const r=W.webFolder(html,given,files);fs.mkdirSync(out,{recursive:true});
  for(const n in r.files)fs.writeFileSync(path.join(out,n),r.files[n]);
  for(const ic of r.icons)fs.writeFileSync(path.join(out,ic.name),W.pngFrom(W.iconPixels(ic.size,r.info.code,r.info.accent),ic.size,b=>zlib.deflateSync(b,{level:9})));
  return r;
}
/* a site: each app in its own folder (named after its short name), and a front page. Apps the generator made get the
   site's address for them written into their spec first, so a phone's file preview can point people to the real app. */
function site(cfg,dir,out){
  const base=(cfg.base||'').replace(/\/?$/,'/'),apps=[];fs.mkdirSync(out,{recursive:true});
  /* 1.18: Share is off unless site.json says "share": true, so a private site never offers a link */
  const shareOn=cfg.share===true;if(shareOn&&!/^https:\/\//.test(base))fail('"share": true needs a "base" address that starts with https://.');
  /* 1.12: categories. Each listed category needs a folder name of its own; an app's category must be one of them */
  const catList=(cfg.categories||[]).map(c=>typeof c==='string'?{name:c}:c).filter(c=>c&&String(c.name||'').trim());
  const catFolder=n=>{const c=catList.find(x=>String(x.name).trim()===n);return c&&!c.link?String(c.folder).trim():null};
  for(const c of catList){
    if(c.link){if(!/^https:\/\//.test(String(c.link)))fail(`Category "${c.name}": its "link" must start with https://.`);continue}
    const f=String(c.folder||'').trim();
    if(!/^[a-z0-9][a-z0-9-]{0,40}$/.test(f)||['src','tools','tests','node_modules','install'].includes(f))fail(`Category "${c.name}" needs a "folder" of lowercase letters, digits and hyphens (not src, tools, tests or install).`);
    if(cfg.apps.some(a=>((a.folder||'').trim()||'')===f))fail(`Category "${c.name}" and an app both want the folder "${f}". Give one a different folder.`);
  }
  if(catList.length)for(const a of cfg.apps)for(const n of W.catsOf(a))if(!catList.some(c=>String(c.name).trim()===n))fail(`${a.file||a.name||a.link}: its category "${n}" isn't in the "categories" list in site.json.`);
  /* 1.16: an entry with a "link" and no "file" is an app that lives on another site: listed here, opened there, no folder made */
  for(const a of cfg.apps)if(a.link){const who=a.name||a.code||a.link;
    if(a.file||a.folder)fail(`"${who}": an entry has a "file" and a "folder" (an app built here) or a "link" (an app on another site), not both.`);
    if(!/^https:\/\//.test(String(a.link)))fail(`"${who}": its "link" must start with https://.`);
    if(base&&base!=='/'&&String(a.link).startsWith(base))fail(`"${who}": its "link" is on this site. Give the app one entry with a "file", and a list in "category" to show it under more than one tile.`);
    if(!a.code||!a.name)fail(`"${who}": an app on another site needs a "code" and a "name", since there is no file to read them from.`);
    if(a.accent&&!/^#[0-9a-f]{6}$/i.test(a.accent))fail(`"${who}": its "accent" must be a colour like #0E7C7B.`)}
  if(cfg.contact&&!(cfg.contact.name&&/^https:\/\//.test(String(cfg.contact.url||''))))fail('"contact" needs a "name" and a "url" that starts with https://.');
  if(cfg.parent&&!(cfg.parent.short&&/^https:\/\//.test(String(cfg.parent.url||''))))fail('"parent" needs a "short" name and a "url" that starts with https://.');
  if(cfg.parent&&cfg.parent.logo&&!(Array.isArray(cfg.parent.logo)&&cfg.parent.logo.length&&cfg.parent.logo.every(c=>/^#[0-9a-f]{6}$/i.test(c))))fail('"parent"\'s "logo" must be a list of colours like #0E7C7B: the parent site\'s category accents.');
  /* 1.23: the whole site offline */
  let offline=null;
  if(cfg.offline){
    if(!cfg.app||!cfg.app.short)fail('"offline" needs a front page with an "app" entry.');
    const also=[].concat(cfg.offline.also||[]).map(s=>{let u=null;try{u=new URL(s.url)}catch(e){}
      if(!s.name||!u||!/^https:/.test(base)||u.origin!==new URL(base).origin||!u.pathname.endsWith('/')||s.url===base)fail('"offline": each site in "also" needs a "name" and a "url" that ends in / and is another folder of the same address as "base".');
      return{name:String(s.name),path:u.pathname}});
    offline={short:cfg.app.short,also,not:[]};
  }
  for(const a of cfg.apps){
    if(a.link){const accent=(a.accent||'#0E7C7B').toUpperCase(),px=W.pngFrom(W.iconPixels(128,a.code,accent),128,b=>zlib.deflateSync(b,{level:9}));
      apps.push({code:a.code,name:a.name,tagline:a.tagline||'',accent,link:String(a.link),icon:'data:image/png;base64,'+Buffer.from(px).toString('base64'),section:a.section,category:a.category});
      console.log(`  (link)  ${a.code}: ${a.name}, on another site`);continue}
    let html=read(path.resolve(dir,a.file));const folder=(a.folder||'').trim()||null;
    const r0=G.readApp(html);
    /* 1.10.4: an app made here whose sections are damaged stops the build, so it isn't served as if it were hand-made */
    if(r0.why==='sections')fail(`${a.file}: ${r0.error}`);
    const code=(a.code||(r0.error?W.infoOf(html,a).code:r0.spec.code)).toLowerCase(),f=folder||code,url=base?base+f+'/':'';
    if(!/^[a-z0-9][a-z0-9-]{0,40}$/.test(f)||['src','tools','tests','node_modules'].includes(f))fail(`"${f}" can't be a folder name: use lowercase letters, digits and hyphens, and not src, tools or tests.`);
    if(apps.some(x=>x.folder===f))fail(`Two apps want the folder "${f}". Give one a different "folder" in site.json.`);
    if(!r0.error&&url){const s={...r0.spec,homeUrl:url};const made=G.generate(s,files,r0.regions);html=made.html;for(const n of made.notes)console.error(`Note: ${a.file}: ${n}`)}
    /* the app's ‹ DIS button goes to its first category's hub, when there is one */
    const home=W.catsOf(a).map(catFolder).find(Boolean);
    const hub=cfg.app?{name:cfg.app.name,short:cfg.app.short,url:'../',back:home?'../'+home+'/':'../',how:'../install/',flag:W.hubKey(cfg.app)+':in'}:null;
    /* 1.18: the ribbon: ‹ goes to the app's category page (or the front page), and Share sends the app's public address */
    const ribbon=cfg.ribbon===false||a.ribbon===false?null:{back:{short:cfg.app?cfg.app.short:cfg.short||cfg.title,name:cfg.app?cfg.app.name:cfg.title,url:home?'../'+home+'/':'../',logo:cfg.app&&cfg.app.logo?W.logoSvg(cfg.app.short,catList.map(c=>c.accent)):''},share:shareOn&&a.share!==false};
    const r=writeWeb(html,path.join(out,f),{...a,url,hub,ribbon});apps.push({...r.info,folder:f,section:a.section,category:a.category,offline:a.offline!==false});
    if(offline&&a.offline===false)offline.not.push(r.info.code);
    if(a.keep)fs.writeFileSync(path.join(out,f,a.keep),html);
    console.log(`  ${f}/  ${r.info.code}: ${r.info.name}${r.info.generated?'':' (Home Screen helper added)'}`);
  }
  /* 1.24: every app on the address shares the browser's saved copies, so an old code that is another app's code now would clear that app's copy */
  for(const x of apps)for(const c of x.oldCodes||[]){const y=apps.find(z=>z!==x&&String(z.code).toUpperCase()===c);
    if(y)fail(`${x.code}: its old code ${c} is the code of another app here (${y.name}), so clearing old copies would clear that app's. Take ${c} out of "oldCodes".`)}
  const groups=W.groupApps(cfg.sections,apps),cats=W.groupCats(catList,apps);
  for(const g of groups)if(g.id==='more-apps')console.error(`Note: ${g.apps.map(x=>x.folder||x.code).join(', ')} ${g.apps.length===1?'has':'have'} no "section" from the "sections" list in site.json, so ${g.apps.length===1?'it goes':'they go'} under More Apps.`);
  const siteInfo={title:cfg.title||'Apps',tagline:cfg.tagline||'',accent:cfg.accent||'#3D4FB5',foot:cfg.foot||'',sections:cfg.sections,categories:catList,app:cfg.app,parent:cfg.parent,credits:[].concat(cfg.credits||[]).map(String),contact:cfg.contact,share:shareOn,base,offline};
  fs.writeFileSync(path.join(out,'index.html'),W.siteIndex(siteInfo,apps,files));
  /* 1.12: one hub page per category, in its own folder */
  for(const c of cats){if(c.link)continue;
    if(c.id==='more-apps')console.error(`Note: ${c.apps.map(x=>x.folder||x.code).join(', ')} ${c.apps.length===1?'has':'have'} no "category" from the "categories" list in site.json, so ${c.apps.length===1?'it goes':'they go'} under More Apps.`);
    fs.mkdirSync(path.join(out,c.folder),{recursive:true});fs.writeFileSync(path.join(out,c.folder,'index.html'),W.siteIndex(siteInfo,apps,files,c));
    console.log(`  ${c.folder}/  hub: ${c.name} (${c.apps.length} app${c.apps.length===1?'':'s'})`)}
  /* the front page's own Home Screen icons, so it doesn't use the first app's */
  for(const ic of W.SITE_ICONS)fs.writeFileSync(path.join(out,ic.name),W.pngFrom(W.siteIconPixels(ic.size,cfg.accent||'#3D4FB5',cfg.app&&cfg.app.logo?{short:cfg.app.short,colours:catList.map(c=>c.accent)}:null),ic.size,b=>zlib.deflateSync(b,{level:9})));
  fs.writeFileSync(path.join(out,'.nojekyll'),'');
  /* DIS: with "app" in site.json, the front page is a launcher with its own manifest and a Show Me How page at install/ */
  if(cfg.app){
    fs.writeFileSync(path.join(out,'manifest.webmanifest'),JSON.stringify(W.siteManifest({...cfg,accent:cfg.accent||'#3D4FB5'}),null,2));
    const how=path.join(here,'html','install.html');
    if(fs.existsSync(how)){fs.mkdirSync(path.join(out,'install'),{recursive:true});fs.writeFileSync(path.join(out,'install','index.html'),W.installPage(read(how),{...cfg,offline}))}
    console.log(`  ./  ${cfg.app.short}: ${cfg.app.name} (front page, manifest${fs.existsSync(how)?', install/':''})`);
  }
  /* 1.23: sw.js lists every page, icon and app to save, each with a mark made from its contents, so any change to the site is a new version */
  if(offline){
    const list={},mine=apps.filter(x=>!x.link&&x.offline).map(x=>x.folder),dirs=['',...cats.filter(c=>!c.link).map(c=>c.folder),'install',...mine];
    for(const d of dirs)for(const n of ['index.html','manifest.webmanifest',...W.SITE_ICONS.map(i=>i.name)]){const f=path.join(out,d,n);
      if(fs.existsSync(f))list['./'+(d?d+'/':'')+(n==='index.html'?'':n)]=crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0,12)}
    /* the pictures of apps that are left out still show on the front page */
    for(const x of apps)if(!x.link&&!x.offline)list['./'+x.folder+'/icon-192.png']=crypto.createHash('sha256').update(fs.readFileSync(path.join(out,x.folder,'icon-192.png'))).digest('hex').slice(0,12);
    fs.writeFileSync(path.join(out,'sw.js'),W.offlineSw(cfg.app.short,mine,list));
    console.log(`  sw.js  saves the site offline: ${mine.length} app${mine.length===1?'':'s'}, ${Object.keys(list).length} files${offline.not.length?`; left out: ${offline.not.join(', ')}`:''}`);
  }
  /* the README's app list follows site.json: a line "__APPS__" becomes one line per app, under a heading per section if there are sections */
  const line=x=>x.link?`- [${x.code}](${x.link}): ${x.name}, on another site`:`- [\`${x.folder}/\`](${base?base+x.folder+'/':x.folder+'/'}): ${x.code}, ${x.name}`;
  const byCat=cats.length?cats.map(c=>`### ${c.name}\n\n${c.link?`- [${c.name}](${c.link}): another site`:c.apps.map(line).join('\n')}`).join('\n\n'):'';
  const list=byCat||(groups.length?groups.map(g=>`### ${g.name}\n\n${g.apps.map(line).join('\n')}`).join('\n\n'):apps.map(line).join('\n'));
  if(cfg.readme)fs.writeFileSync(path.join(out,'README.md'),cfg.readme.map(l=>l==='__APPS__'?list:l).join('\n')+'\n');
  const made=apps.filter(x=>!x.link).length,far=apps.length-made;
  console.log(`Made the site in ${out}: a front page and ${made} app${made===1?'':'s'}${far?`, and ${far} listed from another site`:''}.`);
}
try{
const presetFrom=id=>G.preset(id)||fail(`There is no preset called ${id}. The presets are ${G.PRESETS.map(p=>p.id).join(', ')}.`);
if(cmd==='presets'&&!a)for(const p of G.PRESETS)console.log(`${p.id.padEnd(9)}${p.group}: ${p.label}. ${p.when}`);
else if(cmd==='presets')console.log(JSON.stringify(presetFrom(a),null,2));
else if(cmd==='new'&&a==='--preset'&&b&&c)write(c,G.generate(presetFrom(b),files));
else if(cmd==='new'&&a&&b)write(b,G.generate(specFrom(a),files));
else if(cmd==='upgrade'&&a&&b){const r=G.readApp(read(a));if(r.error)fail(r.error);write(b,G.generate(c?specFrom(c):r.spec,files,r.regions))}
else if(cmd==='spec'&&a){const r=G.readApp(read(a));if(r.error)fail(r.error);console.log(JSON.stringify(r.spec,null,2))}
else if(cmd==='brief'&&a)console.log(G.brief(specFrom(a)));
else if(cmd==='test-brief'&&a)console.log(G.testBrief(specFrom(a)));
else if(cmd==='web'&&a&&b){const r=writeWeb(read(a),b,flags(process.argv.slice(5)));console.log(`Made the web folder ${b} for ${r.info.code}.`)}
else if(cmd==='logo'&&a&&/^#[0-9a-f]{6}$/i.test(b||''))console.log(G.logoFor(a,b));
else if(cmd==='site'&&a&&b)site(JSON.parse(read(a)),path.dirname(path.resolve(a)),b);
else fail('Usage:\n  node cli.js new spec.json app.html\n  node cli.js new --preset live game.html\n  node cli.js presets [name]\n  node cli.js upgrade old-app.html app.html [spec.json]\n  node cli.js spec app.html\n  node cli.js brief spec.json|app.html\n  node cli.js test-brief spec.json|app.html\n  node cli.js web app.html folder [--code X --name N --accent #hex --url https://...]\n  node cli.js logo CODE #accent\n  node cli.js site site.json folder');
}catch(e){fail('That didn\u2019t work: '+(e&&e.message||e))}   /* a plain message, not a stack trace */
