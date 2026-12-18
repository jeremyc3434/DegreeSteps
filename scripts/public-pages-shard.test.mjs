/** The sharded public-pages browser suite keeps every suite exactly once and the required check name. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {SUITES,DEFAULT_SHARD_TOTAL,partitionSuites,suitesForShard,parseShard,resolveShard} from './public-pages-shard.mjs';

const script=new URL('./public-pages-shard.mjs',import.meta.url).pathname;
const workflow=await readFile(new URL('../.github/workflows/editorial-browser.yml',import.meta.url),'utf8');
const all=SUITES.map(suite=>suite.file);
const run=(args,env={})=>spawnSync(process.execPath,[script,...args],{encoding:'utf8',env:{...process.env,PUBLIC_PAGES_SHARD_INDEX:'',PUBLIC_PAGES_SHARD_TOTAL:'',...env}});
const lines=output=>output.split('\n').filter(Boolean);

test('the shard list matches the suites the workflow runs, in the original order',()=>{
  const step=workflow.match(/      - name: Check desktop and phone journeys\n([\s\S]*?)(?=      - name: Report browser QA execution)/)?.[1];
  assert(step,'The browser journeys step remains present.');
  const invoked=[...step.matchAll(/^          node ([a-z0-9-]+\.test\.cjs)$/gm)].map(match=>match[1]);
  assert.deepEqual(invoked,all);
  for(const file of all)assert.match(step,new RegExp('if shard_runs '+file.replace(/\./g,'\\.')+'; then'),file+' is gated by its shard.');
});

test('default 1/1 returns the full set in the original order',()=>{
  assert.deepEqual(suitesForShard(1,1),all);
  assert.deepEqual(lines(run([]).stdout),all);
  assert.deepEqual(lines(run(['--shard','1/1']).stdout),all);
});

test('shards 1..N are deterministic, complete, duplicate-free and runtime-balanced for 2..8 shards',()=>{
  for(let total=2;total<=8;total++){
    const shards=Array.from({length:total},(_,i)=>suitesForShard(i+1,total));
    const union=shards.flat();
    assert.equal(union.length,all.length,'total '+total+': no duplicates');
    assert.deepEqual([...union].sort(),[...all].sort(),'total '+total+': union equals the full set');
    const again=Array.from({length:total},(_,i)=>suitesForShard(i+1,total));
    assert.deepEqual(again,shards,'total '+total+': deterministic');
    for(const shard of shards){
      const positions=shard.map(file=>all.indexOf(file));
      assert.deepEqual(positions,[...positions].sort((a,b)=>a-b),'suites keep the original order inside a shard');
    }
    // Shards are balanced by measured runtime (suite counts differ because suites differ in cost).
    if(total<=all.length){
      const loads=partitionSuites(SUITES,total).map(shard=>shard.weight);
      const heaviest=Math.max(...SUITES.map(suite=>suite.weight));
      assert(Math.max(...loads)<=Math.max(heaviest,Math.ceil(loads.reduce((a,b)=>a+b,0)/total)+heaviest/2),'total '+total+': '+loads.join(','));
    }
  }
});

test('the 4 CI shards are balanced by measured runtime, and the workflow uses 4 shards',()=>{
  const weights=new Map(SUITES.map(suite=>[suite.file,suite.weight]));
  const loads=partitionSuites(SUITES,DEFAULT_SHARD_TOTAL).map(shard=>shard.weight);
  assert.equal(DEFAULT_SHARD_TOTAL,4);
  // No shard carries more than the single heaviest suite plus the lightest suites needed to fill gaps.
  assert(Math.max(...loads)<=Math.max(...weights.values())+20,'heaviest shard '+Math.max(...loads));
  assert.equal(loads.reduce((a,b)=>a+b,0),SUITES.reduce((sum,suite)=>sum+suite.weight,0));
  assert.match(workflow,/^        shard: \[1, 2, 3, 4\]$/m);
  assert.match(workflow,/PUBLIC_PAGES_SHARD_TOTAL: 4$/m);
  for(let shard=1;shard<=4;shard++){
    const result=run([],{PUBLIC_PAGES_SHARD_INDEX:String(shard),PUBLIC_PAGES_SHARD_TOTAL:'4'});
    assert.equal(result.status,0,result.stderr);
    assert.deepEqual(lines(result.stdout),suitesForShard(shard,4));
  }
});

test('count-balanced partitioning keeps shard sizes within one when weights are equal',()=>{
  const equal=all.map(file=>({file,weight:1}));
  for(let total=1;total<=all.length;total++){
    const counts=partitionSuites(equal,total).map(shard=>shard.suites.length);
    assert(Math.max(...counts)-Math.min(...counts)<=1,'total '+total+': '+counts.join(','));
  }
});

test('invalid shard arguments fail clearly',()=>{
  for(const bad of ['0/4','5/4','1/0','a/4','2','2/','/4','1/2/3','-1/4','1.5/4'])assert.throws(()=>parseShard(bad),/Shard/,bad);
  assert.throws(()=>suitesForShard(3,2),/greater than shard total/);
  assert.throws(()=>resolveShard({env:{PUBLIC_PAGES_SHARD_INDEX:'2'}}),/both/);
  assert.throws(()=>resolveShard({env:{PUBLIC_PAGES_SHARD_TOTAL:'4'}}),/both/);
  assert.throws(()=>resolveShard({env:{PUBLIC_PAGES_SHARD_INDEX:'x',PUBLIC_PAGES_SHARD_TOTAL:'4'}}),/positive integer/);
  assert.deepEqual(resolveShard({env:{}}),{index:1,total:1});
  for(const args of [['--shard','5/4'],['--shard','nope'],['--bogus'],['--plan','--total','0']]){
    const result=run(args);
    assert.equal(result.status,2,args.join(' '));
    assert.equal(result.stdout,'');
    assert.match(result.stderr,/^public-pages-shard: /);
  }
  const partial=run([],{PUBLIC_PAGES_SHARD_INDEX:'2'});
  assert.equal(partial.status,2);
});

test('the required public-pages check keeps its name and fails unless every shard succeeded',()=>{
  assert.match(workflow,/^  public-pages:\n    needs: \[public-pages-scope, public-pages-shard\]\n    if: always\(\)$/m);
  assert.match(workflow,/^  public-pages-shard:\n    name: public-pages-shard \(\$\{\{ matrix\.shard \}\}\/4\)$/m);
  assert.match(workflow,/^    if: needs\.public-pages-scope\.outputs\.relevant == 'true'$/m);
  assert.match(workflow,/SHARDS_RESULT" != "success"/);
  assert.match(workflow,/SCOPE_RESULT" != "success"/);
  assert.match(workflow,/^  pull_request:\n(?!    paths)/m);
  const jobs=[...workflow.matchAll(/^  ([a-z-]+):$/gm)].map(match=>match[1]);
  assert.deepEqual(jobs,['public-pages-scope','public-pages-shard','public-pages','calculator']);
});
