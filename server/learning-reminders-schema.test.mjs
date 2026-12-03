import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';

const journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8'));
const migrate=()=>{const db=new DatabaseSync(':memory:');for(const m of journal.entries)db.exec(readFileSync(new URL('../drizzle/'+m.tag+'.sql',import.meta.url),'utf8'));return db;};
const insert=(db,row={})=>{const r={user_id:'u1',email:'student@example.invalid',opt_in:1,weekday:1,local_hour:9,timezone:'America/New_York',digest_json:'{"due":3,"behind":0}',digest_updated_at:1,last_sent_week:'2026-W49',unsubscribe_token_hash:'a'.repeat(64),...row};const keys=Object.keys(r);db.prepare('INSERT INTO learning_reminders('+keys.join(',')+') VALUES ('+keys.map(()=>'?').join(',')+')').run(...Object.values(r));};

test('D1-0025 is additive: one new table, journal entry 25, no existing table touched',()=>{
  assert.equal(journal.entries.find(entry=>entry.idx===25)?.tag,'0025_learning_reminders');
  const sql=readFileSync(new URL('../drizzle/0025_learning_reminders.sql',import.meta.url),'utf8');
  assert.doesNotMatch(sql,/\b(?:ALTER|DROP|UPDATE|DELETE|INSERT)\b/i);
  assert.deepEqual([...sql.matchAll(/CREATE (?:UNIQUE )?(?:TABLE|INDEX) `([a-z_]+)`/g)].map(m=>m[1]),['learning_reminders','learning_reminders_due','learning_reminders_unsubscribe']);
});

test('learning_reminders keeps only settings and a counts-only digest',()=>{
  const db=migrate();
  assert.deepEqual(db.prepare('PRAGMA table_info(learning_reminders)').all().map(c=>c.name),['user_id','email','opt_in','weekday','local_hour','timezone','digest_json','digest_updated_at','last_sent_week','unsubscribe_token_hash']);
  insert(db);insert(db,{user_id:'u2',unsubscribe_token_hash:null,digest_json:null,last_sent_week:null,digest_updated_at:null});
  const defaults=db.prepare("INSERT INTO learning_reminders(user_id,email,timezone) VALUES ('u3','x@y.invalid','UTC') RETURNING opt_in,weekday,local_hour").get();
  assert.deepEqual({...defaults},{opt_in:0,weekday:1,local_hour:9},'Reminders default to off');
  for(const bad of [{opt_in:2},{weekday:7},{weekday:-1},{local_hour:24},{timezone:''},{email:'x'},{digest_json:'not json'},{digest_json:JSON.stringify({due:'x'.repeat(1200)})},{unsubscribe_token_hash:'short'},{last_sent_week:'w'}])
    assert.throws(()=>insert(db,{user_id:'bad-'+Object.keys(bad)[0],unsubscribe_token_hash:null,...bad}),/CHECK constraint/,JSON.stringify(bad));
  assert.throws(()=>insert(db,{user_id:'u4'}),/UNIQUE/,'Unsubscribe tokens are unique');
  assert.throws(()=>insert(db,{unsubscribe_token_hash:'b'.repeat(64)}),/UNIQUE|PRIMARY/,'One row per student');
  db.close();
});
