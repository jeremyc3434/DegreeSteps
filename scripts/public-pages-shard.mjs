#!/usr/bin/env node
// Deterministic, weight-balanced sharding for the public-pages browser suites in
// .github/workflows/editorial-browser.yml. Each suite is one unchanged test file; sharding only
// decides which CI shard runs it. With no shard given (or 1/1) every suite runs in the original order.
//
// Usage:
//   node scripts/public-pages-shard.mjs [--list] [--shard I/N]
//   node scripts/public-pages-shard.mjs --plan [--total N]
// Shard can also come from PUBLIC_PAGES_SHARD_INDEX / PUBLIC_PAGES_SHARD_TOTAL.
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export const DEFAULT_SHARD_TOTAL=4;

// Suites in the exact order the original single public-pages job ran them.
// weight = approximate CI seconds measured from the PR #256 public-pages log.
export const SUITES=[
  {file:'rankings-browser.test.cjs',weight:38},
  {file:'community-signals-browser.test.cjs',weight:16},
  {file:'rankings-reputation-browser.test.cjs',weight:10},
  {file:'finder-loading-browser.test.cjs',weight:21},
  {file:'wgu-source-reuse-browser.test.cjs',weight:9},
  {file:'transfer-coverage-browser.test.cjs',weight:71},
  {file:'research-browser.test.cjs',weight:312},
  {file:'community-starter-pilot-browser.test.cjs',weight:19},
  {file:'plan-starter-discovery-browser.test.cjs',weight:12},
  {file:'priority-starter-student-browser.test.cjs',weight:46},
  {file:'issue56-public-browser.test.cjs',weight:26},
  {file:'homeschool-state-picker-browser.test.cjs',weight:20},
  {file:'guide-saved-items-browser.test.cjs',weight:3},
  {file:'plan-email-browser.test.cjs',weight:35},
  {file:'shared-transfer-browser.test.cjs',weight:8},
  {file:'student-scenarios-browser.test.cjs',weight:49},
  {file:'liberty-online-baselines-browser.test.cjs',weight:107},
  {file:'personal-degree-fit-browser.test.cjs',weight:185},
  {file:'campus-strategy-browser.test.cjs',weight:17},
  {file:'this-week-browser.test.cjs',weight:6},
  {file:'transfer-guide-browser.test.cjs',weight:12},
  {file:'plan-progress-browser.test.cjs',weight:18},
];

function positiveInteger(value,label){
  const text=String(value).trim();
  if(!/^[0-9]+$/.test(text))throw Error(label+' must be a positive integer, got '+JSON.stringify(String(value))+'.');
  const number=Number(text);
  if(number<1)throw Error(label+' must be a positive integer, got '+JSON.stringify(String(value))+'.');
  return number;
}

export function parseShard(spec){
  const match=/^\s*([0-9]+)\s*\/\s*([0-9]+)\s*$/.exec(String(spec));
  if(!match)throw Error('Shard must look like I/N (for example 2/4), got '+JSON.stringify(String(spec))+'.');
  return validateShard(positiveInteger(match[1],'Shard index'),positiveInteger(match[2],'Shard total'));
}

function validateShard(index,total){
  if(index>total)throw Error('Shard index '+index+' is greater than shard total '+total+'.');
  return {index,total};
}

// Longest-processing-time greedy: heaviest suite first, placed on the currently lightest shard
// (lowest shard number on ties). Suites within a shard keep the original workflow order.
export function partitionSuites(suites,total){
  positiveInteger(total,'Shard total');
  const names=new Set();
  for(const suite of suites){
    if(!suite||typeof suite.file!=='string'||!suite.file)throw Error('Every suite needs a file name.');
    if(names.has(suite.file))throw Error('Duplicate suite '+suite.file+'.');
    names.add(suite.file);
    if(!Number.isFinite(suite.weight)||suite.weight<0)throw Error('Suite '+suite.file+' needs a non-negative weight.');
  }
  const order=new Map(suites.map((suite,position)=>[suite.file,position]));
  const shards=Array.from({length:total},()=>({suites:[],weight:0}));
  const heaviestFirst=[...suites].sort((a,b)=>b.weight-a.weight||order.get(a.file)-order.get(b.file));
  for(const suite of heaviestFirst){
    let target=0;
    for(let shard=1;shard<total;shard++)if(shards[shard].weight<shards[target].weight)target=shard;
    shards[target].suites.push(suite.file);
    shards[target].weight+=suite.weight;
  }
  for(const shard of shards)shard.suites.sort((a,b)=>order.get(a)-order.get(b));
  return shards;
}

export function suitesForShard(index,total,suites=SUITES){
  validateShard(index,total);
  if(total===1)return suites.map(suite=>suite.file);
  return partitionSuites(suites,total)[index-1].suites;
}

export function resolveShard({shard,env=process.env}={}){
  if(shard!==undefined)return parseShard(shard);
  const index=env.PUBLIC_PAGES_SHARD_INDEX,total=env.PUBLIC_PAGES_SHARD_TOTAL;
  const hasIndex=index!==undefined&&index!=='',hasTotal=total!==undefined&&total!=='';
  if(!hasIndex&&!hasTotal)return {index:1,total:1};
  if(hasIndex!==hasTotal)throw Error('Set both PUBLIC_PAGES_SHARD_INDEX and PUBLIC_PAGES_SHARD_TOTAL, or neither.');
  return validateShard(positiveInteger(index,'PUBLIC_PAGES_SHARD_INDEX'),positiveInteger(total,'PUBLIC_PAGES_SHARD_TOTAL'));
}

function parseArgs(argv){
  const options={mode:'list'};
  for(let i=0;i<argv.length;i++){
    const arg=argv[i];
    if(arg==='--list')options.mode='list';
    else if(arg==='--plan')options.mode='plan';
    else if(arg==='--shard')options.shard=argv[++i]??'';
    else if(arg.startsWith('--shard='))options.shard=arg.slice('--shard='.length);
    else if(arg==='--total')options.total=argv[++i]??'';
    else if(arg.startsWith('--total='))options.total=arg.slice('--total='.length);
    else throw Error('Unknown argument '+arg+'.');
  }
  return options;
}

function main(argv){
  const options=parseArgs(argv);
  const root=resolve(fileURLToPath(new URL('.',import.meta.url)),'..');
  const missing=SUITES.filter(suite=>!existsSync(resolve(root,suite.file))).map(suite=>suite.file);
  if(missing.length)throw Error('Listed public-pages suites are missing: '+missing.join(', ')+'.');
  if(options.mode==='plan'){
    if(options.shard!==undefined)throw Error('--plan takes --total, not --shard.');
    const total=options.total===undefined?DEFAULT_SHARD_TOTAL:positiveInteger(options.total,'--total');
    partitionSuites(SUITES,total).forEach((shard,i)=>console.log('shard '+(i+1)+'/'+total+' (~'+shard.weight+'s): '+shard.suites.join(' ')));
    return;
  }
  if(options.total!==undefined)throw Error('--total is only used with --plan.');
  const {index,total}=resolveShard({shard:options.shard});
  const selected=suitesForShard(index,total);
  console.error('public-pages shard '+index+'/'+total+': '+selected.length+' of '+SUITES.length+' suites');
  for(const file of selected)console.log(file);
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{main(process.argv.slice(2));}
  catch(error){console.error('public-pages-shard: '+(error&&error.message||error));process.exit(2);}
}
