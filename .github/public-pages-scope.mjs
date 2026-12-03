// Sets relevant=true when this pull request changes a file listed in public-pages-paths.txt
// (or when the workflow is started by hand). Uses only git and Node built-ins.
import {readFileSync,appendFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const out=value=>{console.log('relevant='+value);if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,'relevant='+value+'\n');};
const patterns=readFileSync(new URL('./public-pages-paths.txt',import.meta.url),'utf8').split('\n').map(line=>line.trim()).filter(line=>line&&!line.startsWith('#'));
const toRegex=glob=>new RegExp('^'+glob.split(/(\*\*\/?|\*)/).map(part=>part==='**'||part==='**/'?'.*':part==='*'?'[^/]*':part.replace(/[.+?^${}()|[\]\\]/g,'\\$&')).join('')+'$');
export const matchers=patterns.map(toRegex);
export const relevant=files=>files.some(file=>matchers.some(regex=>regex.test(file)));
if(import.meta.url===`file://${process.argv[1]}`){
  if(process.env.EVENT_NAME!=='pull_request'||!/^[a-f0-9]{40}$/.test(process.env.BASE_SHA||''))out(true);
  else{
    let files;try{files=execFileSync('git',['diff','--name-only',process.env.BASE_SHA+'...HEAD'],{encoding:'utf8'}).split('\n').filter(Boolean);}catch{files=null;}
    // If the change list can't be read, run the full suite rather than skip it.
    if(!files){out(true);}else{const hit=relevant(files);console.log(files.length+' changed files; public-pages suite '+(hit?'runs':'skipped'));out(hit);}
  }
}
