#!/usr/bin/env node
/**
 * Liberty Future Course Request on the three hand-maintained Liberty models (Business residential, Criminal Justice
 * online and residential). The pathway-kit Liberty programs already carry it (scripts/pathway-factory/
 * record-verification-fixes-2026-12-01.mjs); these three files are not generated from a kit, so the same student task,
 * with the catalog's exact wording and its source, is written here. Idempotent: re-running rewrites the same values.
 * It never awards credit; the task only says what Liberty requires before an outside course.
 */
import {join} from 'node:path';
import {readFile,writeFile} from 'node:fs/promises';
import {root,normalizeText} from './pathway-factory/lib.mjs';
import {SCHOOL_STUDENT_TASKS,schoolTaskNote} from './school-student-tasks.mjs';

export const FILES=['dist/data/liberty.json','dist/data/liberty-criminal-justice-online.json','dist/data/liberty-criminal-justice-residential.json'];
const task=SCHOOL_STUDENT_TASKS.find(item=>item.id==='liberty-future-course-request');

export function withFutureCourseRequest(model){
  const next=structuredClone(model),source=structuredClone(task.source);
  // The standalone models' template loader reads any `sourcePages` key as a map of source ids; a page range is plain `pages` here.
  if('sourcePages' in source){source.pages=source.sourcePages;delete source.sourcePages;}
  next.sources=(next.sources||[]).filter(item=>item.id!==source.id).concat([source]);
  next.unresolved=(next.unresolved||[]).filter(note=>note?.id!==task.id).concat([schoolTaskNote(task)]);
  return next;
}
export async function main(){
  const body=normalizeText(await readFile(join(root,task.source.capture),'utf8'));
  if(!body.includes(normalizeText(task.quote)))throw Error('Future Course Request quote not found in the Liberty catalog capture.');
  for(const file of FILES){
    const path=join(root,file),text=await readFile(path,'utf8'),next=JSON.stringify(withFutureCourseRequest(JSON.parse(text)),null,2)+'\n';
    if(next!==text){await writeFile(path,next);console.log('updated',file);}else console.log('unchanged',file);
  }
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href)await main();
