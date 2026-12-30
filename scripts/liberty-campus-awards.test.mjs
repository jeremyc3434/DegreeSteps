import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {applyCompiled,readReviewedOnlineAwards} from './liberty-online-guide-awards.mjs';

const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const online = await readReviewedOnlineAwards();
const campus = JSON.parse(read('dist/data/liberty.json'));

// These are hashes of retained text, not PDF bytes. A printed revision month
// identifies the table we checked, not an effective date or a student's cohort.
function capture(id,edition) {
  const base = 'content/source-captures/'+id;
  const meta = JSON.parse(read(base+'.json'));
  const text = read(base+'.txt');
  assert.equal(createHash('sha256').update(text).digest('hex'),meta.sha256);
  assert.ok(meta.sha256.startsWith(id));
  assert.match(meta.url,/^https:\/\/www\.liberty\.edu\/residential\//);
  assert.equal(text.split('\n')[2],'updated on '+edition);
  return text;
}

test('residential guide editions preserve elective level, subject and one-credit literacy rows', () => {
  const sophia = capture('4b580364a237be19','November 2026');
  const study = capture('74b175e86640ca96','May 2026');
  assert.match(sophia,/^SOPH-0091 BUSI2090 Business Data Analytics 3 BUSI 3XX Business Elective-Upper Level 3$/m);
  assert.match(study,/^SDCM-0077 Accounting 301 Applied Managerial Accounting 3 ACCT 3XX Accounting Elective-Upper Level 3$/m);
  assert.match(sophia,/^SOPH-0102 CS0080 AI Literacy 1 CSIS 1XX .* 1$/m);
  assert.match(sophia,/^SOPH-0099 CS0070 Data Literacy 1 INFT 1XX .* 1$/m);
  assert.match(sophia,/^SOPH-0097 CS0060 Digital Literacy 1 INFT 1XX .* 1$/m);
});

test('research mode keeps upper electives available without filling named business or accounting courses', () => {
  const model = {
    school:'Liberty University',format:'Online',level:'bachelor',catalogYear:'2026-2027',creditSystem:'semester',
    sources:[{id:'catalog',url:'https://catalog.liberty.edu/undergraduate/'}],
    requirements:['BUSI 305','ACCT 301'].map(code => ({
      id:code,code,credits:3,category:'major',sourceIds:['catalog'],options:[]
    })).concat(['BUSI','ACCT'].map(prefix => ({
      id:prefix,credits:3,freeElective:true,category:'electives',upperOnly:true,
      allowedCoursePrefixes:[prefix],sourceIds:['catalog'],options:[]
    })))
  };
  // The compiler caps elective suggestions. Isolate these two awards so the
  // test exercises eligibility independently of how other courses rank.
  const awards = online.awards.filter(row => ['SOPH-0091','SDCM-0077'].includes(row.code));
  const packet = {...online,awards,heldAwards:[],
    summary:{singleAwardRows:2,heldCompositeAwards:0,sourceCoursesRepresented:2}};
  const draft = applyCompiled(model,packet,{includeResearchCandidates:true});
  for (const [code,named,prefix] of [['SOPH-0091','BUSI 305','BUSI'],['SDCM-0077','ACCT 301','ACCT']]) {
    const choice = id => draft.requirements.find(r => r.id===id).options.find(o => o.code===code);
    assert.equal(choice(named),undefined);
    const elective = choice(prefix);
    assert.ok(elective,code);
    assert.equal(elective.receivingCode,prefix+' 3XX');
    assert.equal(elective.credits,3);
    assert.equal(elective.sourceCreditStatus,'unknown');
    assert.equal(elective.eligibilityReview.eligibleToStart,false);
  }
});

test('introductory business stays modality-specific and the biology lab award stays bundled', () => {
  const study = capture('74b175e86640ca96','May 2026');
  assert.match(study,/BUSI 101 \(LUO\).*\nSDCM-0024 Business 100 .*\nBUSI 105 \(Res\)/);
  assert.match(study,/BIOL 101 Principles of Biology\nSDCM-0188 Biology 101L .* 4 & & 4\nBIOL 103 Principles of Biology Lab/);
  const business = campus.requirements.find(r => r.code==='BUSI 105');
  for (const code of ['SOPH-0014','SDCM-0024']) {
    assert.equal(business.options.find(o => o.code===code).receivingCode,'BUSI 105');
    assert.equal(online.awards.find(o => o.code===code).receivingCode,'BUSI 101');
  }
  const bundle = online.heldAwards.find(row => row.codes.includes('SDCM-0188'));
  assert.equal(bundle.receivingCode,'BIOL 101 + BIOL 103');
  assert.equal(bundle.receivingCredits,4);
  assert.equal(bundle.status,'requires-bundled-allocation');
  assert.ok(!online.awards.some(row => row.code==='SDCM-0188'));
});

test('current Liberty Business plans do not substitute Sophia Business Data Analytics for BUSI 305', () => {
  // Limit the check to the affected requirement and provider. Other verified
  // options may be added without making BUSI 305 institution-only.
  const business = campus.requirements.find(r => r.code==='BUSI 305');
  assert.ok(!business.options.some(o => ['SOPH-0091','BUSI2090'].includes(o.code)));
  for (const slug of ['residential','finance-bs-online','hrm-bs-online','marketing-analytics-bs-online']) {
    const html = read('dist/degree-plans/liberty-business-'+slug+'/index.html');
    const progress = JSON.parse(html.match(/id="plan-progress-data"[^>]*>([^<]+)/)[1]);
    const rows = progress.courses.filter(c => c.ids.includes('busi-305'));
    assert.equal(rows.length,1,slug);
    const [row] = rows;
    assert.equal(row.credits,3,slug);
    assert.equal(row.creditSystem,'semester',slug);
    assert.ok(!['SOPH-0091','BUSI2090'].includes(row.code),slug);
    if (row.code==='BUSI 305') {
      assert.equal(row.provider,'University',slug);
      assert.equal(row.outside,false,slug);
    }
  }
});

test('the campus guide compares a named match with an elective using the cited editions', () => {
  const slug = 'transfer-credit-for-campus-degrees';
  const article = JSON.parse(read('content/public-content.json')).articles.find(a => a.slug===slug);
  const page = read('dist/guides/'+slug+'/index.html');
  const lesson = article.sections.find(s => s.paragraphs?.some(p => p.includes('SOPH-0091')));
  const text = lesson.paragraphs.join(' ');
  assert.match(text,/SOPH-0091.*BUSI 3XX.*elective.*Leave BUSI 305/);
  assert.match(text,/SOPH-0015.*ENGL 101/);
  assert.match(text,/SDCM-0024.*BUSI 105 on campus and BUSI 101 online/);
  for (const paragraph of lesson.paragraphs) assert.ok(page.includes(paragraph));
  for (const id of ['4b580364a237be19','74b175e86640ca96']) {
    const meta = JSON.parse(read('content/source-captures/'+id+'.json'));
    const source = article.sources.find(s => s.url===meta.url);
    // The December PDF recheck leaves the November text captures intact.
    assert.equal(meta.fetchedAt.slice(0,10),'2026-11-25');
    assert.equal(source.checkedOn,'2026-12-30');
    assert.ok(page.includes('href="'+meta.url+'"'));
    assert.ok(page.includes(source.title+'</a><small>Checked '+source.checkedOn+'</small>'));
  }
  const url = 'https://degreesteps.com/guides/'+slug+'/';
  assert.ok(page.includes('rel="canonical" href="'+url+'"'));
  assert.ok(page.includes('"mainEntityOfPage":"'+url+'"'));
  assert.ok(read('dist/sitemap.xml').includes('<loc>'+url+'</loc>'));
});
