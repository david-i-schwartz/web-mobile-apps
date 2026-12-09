#!/usr/bin/env node
/* Build a game (or app) from its parts in a folder: spec.json, app-css.css, app-stage.html, app-panels.html, app-code.js.
     node build-parts.js folder out.html
   The parts are the four APP regions, kept apart so they're easy to edit; the result is the usual one-file game. */
const fs=require('fs'),path=require('path'),G=require('./generate.js');
const [dir,out]=process.argv.slice(2);
if(!dir||!out){console.error('Usage: node build-parts.js folder out.html');process.exit(1)}
const files={};for(const f of G.coreFiles)files[f]=fs.readFileSync(path.join(__dirname,f),'utf8');
const rd=n=>{const p=path.join(dir,n);return fs.existsSync(p)?fs.readFileSync(p,'utf8'):''};
const spec=JSON.parse(rd('spec.json'));
const r=G.generate(spec,files,{css:rd('app-css.css'),stage:rd('app-stage.html'),panels:rd('app-panels.html'),code:rd('app-code.js')});
fs.writeFileSync(out,r.html);for(const n of r.notes)console.error('Note: '+n);
console.log(`Made ${out}: ${r.spec.code}: ${r.spec.name} ${r.spec.version} (${r.spec.kind==='game'?'game core':'core'} ${r.spec.core}), ${(r.html.length/1024).toFixed(0)} KB.`);
