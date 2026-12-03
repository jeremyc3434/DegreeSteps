/** Exact retained WGU receiving reviews. No fetch, learner award or publication decision. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {root,loadKit,isMain} from './pathway-factory/lib.mjs';
import {renamedSophiaSource} from './wgu-promote-sophia-identities.mjs';
import {SOURCE_FRESHNESS_DAYS,SOURCE_FRESHNESS_MS} from './source-freshness.mjs';

export const retainedSophiaReceivingReviewId='wgu-two-sophia-retained-receiving-review-2026-11-29';
export const retainedSophiaReceivingContexts=[
  {
    "modelId": "curriculum-wgu-catalog-94e68cf7b91dec17",
    "slug": "healthcare-administration-bs",
    "catalog": "202509",
    "programId": 212,
    "programCode": "BSHA",
    "requirementId": "bsha-introduction-to-communication-connecting-with-others",
    "receivingCode": "D268",
    "sourceCode": "SOPH-0024",
    "agreementId": 7112,
    "agreementVersion": 190,
    "pathwayId": 71122979,
    "mappingId": 24653030075,
    "sourceIds": [
      "wgu-bsha-202509-curriculum-20261123",
      "wgu-bsha-202509-metadata-20261123",
      "wgu-bsha-transfer-guidelines-20261123",
      "wgu-bsha-sophia-7112-v190"
    ]
  },
  {
    "modelId": "curriculum-wgu-catalog-4431e5205a7d441a",
    "slug": "supply-chain-and-operations-management-bs",
    "catalog": "202605",
    "programId": 239,
    "programCode": "BSSCOM",
    "requirementId": "bsscom-introduction-to-communication-connecting-with-others",
    "receivingCode": "D268",
    "sourceCode": "SOPH-0024",
    "agreementId": 7112,
    "agreementVersion": 190,
    "pathwayId": 71122979,
    "mappingId": 24653030079,
    "sourceIds": [
      "wgu-bsscom-202605-curriculum-20261123",
      "wgu-bsscom-202605-metadata-20261123",
      "wgu-bsscom-transfer-guidelines-20261123",
      "wgu-bsscom-sophia-7112-v190"
    ]
  },
  {
    "modelId": "curriculum-wgu-catalog-93e0bd6d0c7171ac",
    "slug": "project-management-bs",
    "catalog": "202607",
    "programId": 243,
    "programCode": "BSPM",
    "requirementId": "bspm-introduction-to-communication-connecting-with-others",
    "receivingCode": "D268",
    "sourceCode": "SOPH-0024",
    "agreementId": 7112,
    "agreementVersion": 190,
    "pathwayId": 71122979,
    "mappingId": 24653030078,
    "sourceIds": [
      "wgu-bspm-202607-curriculum-20261123",
      "wgu-bspm-202607-metadata-20261123",
      "wgu-bspm-transfer-guidelines-20261123",
      "wgu-bspm-sophia-7112-v190"
    ]
  },
  {
    "modelId": "curriculum-wgu-catalog-d734fb4b04eded7c",
    "slug": "information-technology",
    "catalog": "202608",
    "programId": 250,
    "programCode": "BSIT",
    "requirementId": "bsit-influential-communication-through-visual-design-and-storytelling",
    "receivingCode": "D246",
    "sourceCode": "SOPH-0009",
    "agreementId": 7110,
    "agreementVersion": 236,
    "pathwayId": 246530640,
    "mappingId": 24653001495,
    "sourceIds": [
      "wgu-bsit-202608-curriculum-20261123",
      "wgu-bsit-202608-metadata-20261123",
      "wgu-bsit-transfer-guidelines-20261123",
      "wgu-bsit-sophia-7110-v236"
    ]
  },
  {
    "modelId": "curriculum-wgu-bs-data-analytics-reviewed",
    "slug": "data-analytics-bs",
    "catalog": "202309",
    "programId": 92,
    "programCode": "BSDA",
    "requirementId": "bsda-influential-communication-through-visual-design-and-storytelling",
    "receivingCode": "D246",
    "sourceCode": "SOPH-0009",
    "agreementId": 7110,
    "agreementVersion": 236,
    "pathwayId": 246530640,
    "mappingId": 24653001497,
    "sourceIds": [
      "wgu-bsda-202309-curriculum-20261125",
      "wgu-bsda-202309-metadata-20261125",
      "wgu-bsda-transfer-guidelines-20261125",
      "wgu-bsda-sophia-7110-v236"
    ]
  },
  {
    "modelId": "curriculum-wgu-bs-cloud-network-engineering-general-reviewed",
    "slug": "cloud-network-engineering-general-bs",
    "catalog": "202608",
    "programId": 246,
    "programCode": "BSCNE",
    "requirementId": "bscne-influential-communication-through-visual-design-and-storytelling",
    "receivingCode": "D246",
    "sourceCode": "SOPH-0009",
    "agreementId": 7110,
    "agreementVersion": 236,
    "pathwayId": 246530640,
    "mappingId": 24653001498,
    "sourceIds": [
      "wgu-bscne-202608-curriculum-20261125",
      "wgu-bscne-202608-metadata-20261125",
      "wgu-bscne-transfer-guidelines-20261125",
      "wgu-bscne-sophia-7110-v236"
    ]
  },
  {
    "modelId": "curriculum-wgu-bs-cloud-network-engineering-aws-reviewed",
    "slug": "cloud-network-engineering-aws-bs",
    "catalog": "202608",
    "programId": 247,
    "programCode": "BSCNEAWS",
    "requirementId": "bscneaws-influential-communication-through-visual-design-and-storytelling",
    "receivingCode": "D246",
    "sourceCode": "SOPH-0009",
    "agreementId": 7110,
    "agreementVersion": 236,
    "pathwayId": 246530640,
    "mappingId": 24653001499,
    "sourceIds": [
      "wgu-bscneaws-202608-curriculum-20261125",
      "wgu-bscneaws-202608-metadata-20261125",
      "wgu-bscneaws-transfer-guidelines-20261125",
      "wgu-bscneaws-sophia-7110-v236"
    ]
  },
  {
    "modelId": "curriculum-wgu-bs-cloud-network-engineering-cisco-reviewed",
    "slug": "cloud-network-engineering-cisco-bs",
    "catalog": "202608",
    "programId": 248,
    "programCode": "BSCNECIS",
    "requirementId": "bscnecis-influential-communication-through-visual-design-and-storytelling",
    "receivingCode": "D246",
    "sourceCode": "SOPH-0009",
    "agreementId": 7110,
    "agreementVersion": 236,
    "pathwayId": 246530640,
    "mappingId": 24653001500,
    "sourceIds": [
      "wgu-bscnecis-202608-curriculum-20261125",
      "wgu-bscnecis-202608-metadata-20261125",
      "wgu-bscnecis-transfer-guidelines-20261125",
      "wgu-bscnecis-sophia-7110-v236"
    ]
  },
  {
    "modelId": "curriculum-wgu-bs-cloud-network-engineering-azure-reviewed",
    "slug": "cloud-network-engineering-azure-bs",
    "catalog": "202608",
    "programId": 249,
    "programCode": "BSCNEAZR",
    "requirementId": "bscneazr-influential-communication-through-visual-design-and-storytelling",
    "receivingCode": "D246",
    "sourceCode": "SOPH-0009",
    "agreementId": 7110,
    "agreementVersion": 236,
    "pathwayId": 246530640,
    "mappingId": 24653001501,
    "sourceIds": [
      "wgu-bscneazr-202608-curriculum-20261125",
      "wgu-bscneazr-202608-metadata-20261125",
      "wgu-bscneazr-transfer-guidelines-20261125",
      "wgu-bscneazr-sophia-7110-v236"
    ]
  }
];
const retainedCaptures={
  "content/source-captures/64d869ea1931b53e.txt": {
    "sha256": "64d869ea1931b53ea336860d2a5e6fd710c52a44cc24d8b8df26be5ada5b6353",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/program-data?pamsCodes=BSHS%3B202406"
  },
  "content/source-captures/4847ac27eab31ba8.txt": {
    "sha256": "4847ac27eab31ba84a3989317811647d6431c4e5ccbf19af6e3a6de2e3b15a82",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/program/college/HE"
  },
  "content/source-captures/34e0cc418bbfa6b1.txt": {
    "sha256": "34e0cc418bbfa6b103e79f4082d0d58b675a66f7e76458cf285f7cdae41ee35c",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/transfer-guidelines/programs?programsCode=167"
  },
  "content/source-captures/9df84b626c37c04c.txt": {
    "sha256": "9df84b626c37c04cfcac634d477eb3ce9581403fa91ede0930372c40d77edef3",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/partner-agreement/7111"
  },
  "content/source-captures/55cb90f443ed65f2.txt": {
    "sha256": "55cb90f443ed65f219ae293b8eab577b4bd209190d49aef1cddfeb79305bcf6b",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/program-data?pamsCodes=BSPH%3B202409"
  },
  "content/source-captures/5e0b2d26434f8782.txt": {
    "sha256": "5e0b2d26434f878225c6aa28c2139420e05df38620652d4d607aedc3ff0da845",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/transfer-guidelines/programs?programsCode=168"
  },
  "content/source-captures/5d4723b721ea0e19.txt": {
    "sha256": "5d4723b721ea0e1922a6aa287751e9c372fdac0049bf62b8a4076c0f2f3fb642",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/program-data?pamsCodes=BSHA%3B202509"
  },
  "content/source-captures/c9033a03068b5300.txt": {
    "sha256": "c9033a03068b5300a46051deec9a7fde098749c9b5caeca94230a185774d887d",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/program/college/BU"
  },
  "content/source-captures/b0876af0cdc884fa.txt": {
    "sha256": "b0876af0cdc884fa31533cba124144309ded62ba001a19171951d103e7dfed29",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/transfer-guidelines/programs?programsCode=212"
  },
  "content/source-captures/2d9765176d6e88ab.txt": {
    "sha256": "2d9765176d6e88abace4842e0c371e12c0bf42cb5b4dabfcf0679711c6a1f2b0",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/partner-agreement/7112"
  },
  "content/source-captures/3ad7a84bdb056d03.txt": {
    "sha256": "3ad7a84bdb056d03446b1e4f69aeb668f5efa3b0b0007cd26f29ef72497ae917",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/program-data?pamsCodes=BSSCOM%3B202605"
  },
  "content/source-captures/6ed18d984d4ead0b.txt": {
    "sha256": "6ed18d984d4ead0b3b0b7746b22357d98cd252f76a657198782cb1987c715b97",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/transfer-guidelines/programs?programsCode=239"
  },
  "content/source-captures/1805741d1836a237.txt": {
    "sha256": "1805741d1836a2377d410eb771057046164cccbe1c5b7793687f2f9cd761ef81",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/program-data?pamsCodes=BSPM%3B202607"
  },
  "content/source-captures/cfdd2de484070237.txt": {
    "sha256": "cfdd2de48407023717f34dbee178d8aa5d32d6e392da9be20c6645ea9fb16bbc",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/transfer-guidelines/programs?programsCode=243"
  },
  "content/source-captures/53209f34db8e7d5a.txt": {
    "sha256": "53209f34db8e7d5a9826619ad329113e3b2647d48676a73fa1793ec8e80755ea",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/program-data?pamsCodes=BSIT%3B202608"
  },
  "content/source-captures/c0f1e682efb3df5c.txt": {
    "sha256": "c0f1e682efb3df5cb0cfad876384cc87ac50b7d0d48963833b0522490392a893",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/program/college/IT"
  },
  "content/source-captures/03c73bc3a14c946f.txt": {
    "sha256": "03c73bc3a14c946f7d2ae71025f7932cd5f6dbf609c8e3c2355c86d4df00d3d1",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/transfer-guidelines/programs?programsCode=250"
  },
  "content/source-captures/186d4e3a3fda7a15.txt": {
    "sha256": "186d4e3a3fda7a1507b66792e79edf038eea0a0195b5f9defde9cfaf0d1b0d4f",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/partner-agreement/7110"
  },
  "content/source-captures/94906dc08482543f.txt": {
    "sha256": "94906dc08482543fa553055bdadd8f835cc30bf36bfe3b0321ea28020d51c573",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/program-data?pamsCodes=BSPSY%3B202404"
  },
  "content/source-captures/8d34bfd3fc9508cc.txt": {
    "sha256": "8d34bfd3fc9508ccbecf7ac55b9554bf1e799fa6d2fa325d2b0b900a8920b88a",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/transfer-guidelines/programs?programsCode=147"
  },
  "content/source-captures/5d0318df35ced376.txt": {
    "sha256": "5d0318df35ced3763d913d324675a95549bf1a0f13b7c128b26d0ed3e13c4b8f",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/program-data?pamsCodes=BSCSIA%3B202610"
  },
  "content/source-captures/078735ddeb8a6210.txt": {
    "sha256": "078735ddeb8a6210522fb9f23e92f3bf762c97757c77a324922dafd6953ed64f",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/transfer-guidelines/programs?programsCode=253"
  },
  "content/source-captures/1999836f03e4ba20.txt": {
    "sha256": "1999836f03e4ba20088f9ec9378fa23182ce40bcb67778e942660d6313cdcce9",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/program-data?pamsCodes=BSCS%3B202611"
  },
  "content/source-captures/6404c6adab854db6.txt": {
    "sha256": "6404c6adab854db62c699f0abfab2ee89fd7fb4d192a5e220421f32071250bd2",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/transfer-guidelines/programs?programsCode=261"
  },
  "content/source-captures/054523afc6fbe17a.txt": {
    "sha256": "054523afc6fbe17a967231524bab5fc7c4ed693882599fad2a9328a8f456bd42",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/program-data?pamsCodes=BSHIM%3B202612"
  },
  "content/source-captures/0ffb29065aa9978d.txt": {
    "sha256": "0ffb29065aa9978dfeccef16f344e0df466e221b71570a639c294b84ac0363f8",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/transfer-guidelines/programs?programsCode=262"
  },
  "content/source-captures/ffd84576aa5c5171.txt": {
    "sha256": "ffd84576aa5c51719a9653770cf6c4ca849b6b3618c7f9166b42ba2af3e6b014",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/program-data?pamsCodes=BSDA%3B202309"
  },
  "content/source-captures/b600792dabaccf81.txt": {
    "sha256": "b600792dabaccf81e130c745435fa6977c3811ee45780cc7a59b5e7ad7208f8a",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/transfer-guidelines/programs?programsCode=92"
  },
  "content/source-captures/6336aac5d6f508d4.txt": {
    "sha256": "6336aac5d6f508d48bd46cc85804c9a9ed1526fbf3e3b941ffa30adce8887b90",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/program-data?pamsCodes=BSCNE%3B202608"
  },
  "content/source-captures/13cfc03d9d803f5f.txt": {
    "sha256": "13cfc03d9d803f5f03d3454965fbda1bf7f39a371f6f0310319d87d45197cb86",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/transfer-guidelines/programs?programsCode=246"
  },
  "content/source-captures/95defa1b34d5bab7.txt": {
    "sha256": "95defa1b34d5bab7b5ee6657dbf46e0d8cd820d5ae96f1cbf84d270629bb4d2e",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/program-data?pamsCodes=BSCNEAWS%3B202608"
  },
  "content/source-captures/0b9035ec0b286abf.txt": {
    "sha256": "0b9035ec0b286abf6e33ac5085149b89b6c7100b383b9e9a603d9785ba7e74a9",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/transfer-guidelines/programs?programsCode=247"
  },
  "content/source-captures/191969342ddea2e8.txt": {
    "sha256": "191969342ddea2e8cdbb0b710987ffa650213c5d781c94af9d0384aa0dc51688",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/program-data?pamsCodes=BSCNECIS%3B202608"
  },
  "content/source-captures/a29f9b9ff91cb91a.txt": {
    "sha256": "a29f9b9ff91cb91ab6428231f44d851b81feb0bb0cf29626e23dcfe950a01aab",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/transfer-guidelines/programs?programsCode=248"
  },
  "content/source-captures/7fe477220fe0d9b9.txt": {
    "sha256": "7fe477220fe0d9b99d0d8df11a5b93d7a4c5ed2b06c0231c9fd14d541f581325",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/program-data?pamsCodes=BSCNEAZR%3B202608"
  },
  "content/source-captures/b6cb17f2fa63b75c.txt": {
    "sha256": "b6cb17f2fa63b75c07dfcb6e15d19a985890cce603623881d94941ecc8926712",
    "url": "https://marketing-api-gateway.wgu.edu/partner/v1/public/transfer-guidelines/programs?programsCode=249"
  }
};
const list=value=>Array.isArray(value)?value:[],clone=structuredClone,hash=value=>createHash('sha256').update(value).digest('hex');
const expectedIdentities={
 'SOPH-0024':{providerCode:'COMM1002',start:'2026-08-01',end:'2029-07-31',sources:{'wgu-global-sophia--liberty-core-soph-0024-current-ace-2026-11-24':'fab9edb38527cfd30462b5ba8d94d1cde2e5473943e10607a195e7ac3b2db821','wgu-global-sophia--liberty-core-soph-0024-current-syllabus-2026-11-24':'e2b56e57bb4bbf64f34e661648747502e8c13a35d24d7f694aa02dc3ee1905cb'}},
 'SOPH-0009':{providerCode:'COMM1005',start:'2025-05-01',end:'2028-04-30',sources:{'wgu-global-sophia--liberty-core-soph-0009-current-ace-2026-11-24':'8de97c3ee2bad27ac4c51e1555635f0c7761995810599f73f7b38e585fb10593'}}
};
const stamp=value=>{assert(/^20\d\d-\d\d-\d\d$/.test(value||''));const n=Date.parse(value+'T00:00:00Z');assert(Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===value);return n;};
function current(value,asOf){const age=stamp(asOf)-stamp(value);assert(age>=0&&age<SOURCE_FRESHNESS_MS,`Use a current reviewed source within the ${SOURCE_FRESHNESS_DAYS}-day rule.`);}
function refs(value){
 if(Array.isArray(value))return value.map(refs);
 if(!value||typeof value!=='object')return value;
 return Object.fromEntries(Object.entries(value).map(([key,child])=>[key,Array.isArray(child)&&(key==='sourceIds'||/SourceIds$/.test(key))?child.map(renamedSophiaSource):refs(child)]));
}
function identityFor(bundle,code,asOf){
 const expected=expectedIdentities[code],course=list(bundle?.courses).find(row=>row.code===code);assert(expected&&course,'A separately reviewed original identity is required.');
 for(const key of ['receivingCode','receivingTitle','receivingAwardId','mappingEvidence','universityMapRecord','credits','creditSystem','evidence'])assert(!Object.hasOwn(course,key),'Receiving awards cannot establish an original provider identity.');
 assert.equal(course.provider,'Sophia');assert.equal(course.aceId,code);assert.equal(course.sourceCredits,3);assert.equal(course.sourceCreditSystem,'semester');assert.equal(course.sourceUpper,false);assert.equal(course.courseVersion,5);assert.equal(course.sourceCreditStatus,'verified');
 assert.equal(course.providerCourseCode.split(' (')[0],expected.providerCode);assert.equal(course.recommendationStart,expected.start);assert.equal(course.recommendationEnd,expected.end);assert(expected.start<=asOf&&asOf<=expected.end);current(course.identityCheckedOn,asOf);
 assert.equal(course.providerCoursePassingPercent,70);assert.equal(course.sourceCreditVerification.credits,3);assert.equal(course.sourceCreditVerification.creditSystem,'semester');
 assert.deepEqual([...course.identitySourceIds].sort(),Object.keys(expected.sources).sort());assert.deepEqual([...course.sourceCreditVerification.sourceIds].sort(),[...course.identitySourceIds].sort());
 assert(course.recommendationPeriodSourceIds.length&&course.recommendationPeriodSourceIds.every(id=>course.identitySourceIds.includes(id)));
 for(const id of course.identitySourceIds){
  const source=list(bundle.sources).find(row=>row.id===id);assert(source,'Independent source reference is missing.');
  const url=new URL(source.url);assert(url.protocol==='https:'&&!url.username&&!url.password&&['acenet.edu','www.acenet.edu','sophia.org','www.sophia.org','cdn2.sophia.org'].includes(url.hostname));
  assert(['ace','provider'].includes(source.kind)&&source.roles.includes('provider-identity'));current(source.checkedOn||source.checked,asOf);
  assert.equal(source.sha256||String(source.sourceContentHash||'').replace(/^sha256:/,''),expected.sources[id],'The original retained independent capture must stay bound.');
 }
 const {provider:_provider,code:_code,creditOrigin:_origin,sourceType:_type,...facts}=refs(course);
 return facts;
}

const receivingWriterReviewIds=new Set(['wgu-current-agreement-ledgers-2026-11-23','wgu-bsda-exact-program-review-2026-11-25','wgu-cloud-network-family-2026-11-25']);
/** Discover every two-code row owned by the existing reviewed generators.
 * No per-program inclusion list can hide a newly emitted placement. These
 * contexts are inputs to primary-byte verification, never evidence themselves. */
export function discoverRetainedSophiaReceivingContexts(kit){
 const contexts=[];
 for(const row of kit.equivalencies.equivalencies){
  if(row.provider!=='Sophia'||!expectedIdentities[row.code]||!receivingWriterReviewIds.has(row.mappingReviewId))continue;
  assert.deepEqual(Object.keys(row.placements||{}),row.scope?.programs,'Receiving placement and exact program scope must agree.');
  assert.equal(row.scope.programs.length,1,'A receiving claim must remain specific to one program.');
  const slug=row.scope.programs[0],program=kit.programs.find(item=>item.slug===slug);assert(program);
  const map=row.universityMapRecord;assert(map&&row.sourceIds?.length===1);
  const agreement=program.sources.find(source=>source.id===row.sourceIds[0]);assert(agreement);
  const requirements=program.requirements.filter(item=>item.code===row.receivingCode);assert.equal(requirements.length,1);
  const programId=map.programId,catalog=map.catalogTerm;
  const scoped=program.sources.filter(source=>source.scope?.programId===programId&&source.scope?.catalogYear===catalog);
  const exactSource=(path,preferredIds=[])=>{const candidates=scoped.filter(source=>new URL(source.url).pathname.startsWith(path));assert(candidates.length,slug+' '+path+' exact source');for(const source of candidates){assert.equal(source.capture,candidates[0].capture,'Aliases must bind the same retained bytes.');assert.equal(source.url,candidates[0].url);assert.deepEqual(source.scope,candidates[0].scope);}return candidates.find(source=>preferredIds.includes(source.id))||candidates[0];};
  const ledger=exactSource('/partner/v1/public/program-data',requirements[0].sourceIds),metadata=exactSource('/partner/v1/public/program/college/',row.conditionSourceIds),guidelines=exactSource('/partner/v1/public/transfer-guidelines/programs');
  assert.equal(new URL(ledger.url).searchParams.get('pamsCodes'),metadata.scope.programCode+';'+catalog);assert.equal(new URL(guidelines.url).searchParams.get('programsCode'),String(programId));assert.equal(new URL(agreement.url).pathname,'/partner/v1/public/partner-agreement/'+map.agreementId);
  assert.equal(row.receivingCode,row.code==='SOPH-0024'?'D268':'D246');
  contexts.push({modelId:program.modelId,slug,catalog,programId,programCode:metadata.scope.programCode,requirementId:requirements[0].id,receivingCode:row.receivingCode,sourceCode:row.code,agreementId:map.agreementId,agreementVersion:map.agreementRecordVersion,pathwayId:map.pathwayId,mappingId:map.mappingId,sourceIds:[ledger.id,metadata.id,guidelines.id,agreement.id]});
 }
 assert(contexts.length,'No current two-code receiving claims were found.');
 return contexts.sort((a,b)=>(a.slug+'/'+a.sourceCode).localeCompare(b.slug+'/'+b.sourceCode));
}

/** Build exact retained receiving placements. It never fetches
 * or writes, and makes no decision about whole-plan publication readiness. */
export async function buildRetainedSophiaReceivingReview({kit,identityBundle,asOf='2026-11-29',read=path=>readFile(resolve(root,path)),contexts=retainedSophiaReceivingContexts}={}){
 stamp(asOf);assert(asOf>='2026-11-29');assert.equal(kit?.school?.name,'Western Governors University');
 const cache=new Map(),rows=[],programs=[],claims=[],identityCaptures=[];
 for(const code of new Set(contexts.map(context=>context.sourceCode))){
  identityFor(identityBundle,code,asOf);
  for(const [id,sha256]of Object.entries(expectedIdentities[code].sources)){
   const source=identityBundle.sources.find(item=>item.id===id),bytes=Buffer.from(await read(source.capture)),metadata=JSON.parse(await read(source.captureMetadataPath));
   assert.equal(hash(bytes),sha256,'Retained independent source bytes changed.');assert.equal(metadata.sha256,sha256);assert.equal(metadata.status,200);assert.equal(metadata.url,source.url);assert.equal(metadata.finalUrl,source.url);current(metadata.fetchedAt.slice(0,10),asOf);
   identityCaptures.push({sourceId:id,path:source.capture,sha256,url:source.url,fetchedAt:metadata.fetchedAt,reviewedOn:source.checkedOn||source.checked});
  }
 }
 identityCaptures.sort((a,b)=>a.sourceId.localeCompare(b.sourceId));
 async function capture(path){
  const expected=retainedCaptures[path];assert(expected,'This capture is not in the independently reviewed inventory.');
  if(!cache.has(path)){
   const bytes=Buffer.from(await read(path)),metadata=JSON.parse(await read(path.replace(/\.txt$/,'.json')));
   assert.equal(hash(bytes),expected.sha256,'Retained WGU source bytes changed.');assert.equal(metadata.sha256,expected.sha256);assert.equal(metadata.url,expected.url);assert.equal(metadata.finalUrl,expected.url);assert.equal(metadata.status,200);current(metadata.fetchedAt.slice(0,10),asOf);
   cache.set(path,{json:JSON.parse(bytes.toString('utf8')),text:bytes.toString('utf8'),metadata,path,sha256:expected.sha256});
  }
  return cache.get(path);
 }
 for(const context of contexts){
  const program=kit.programs.find(row=>row.slug===context.slug);assert(program,'Exact reviewed WGU program is missing.');
  assert.equal(program.modelId,context.modelId);assert.equal(program.catalog,context.catalog);assert.equal(program.level,'bachelor');
  const requirement=program.requirements.find(row=>row.id===context.requirementId);assert(requirement);assert.equal(program.requirements.filter(row=>row.code===context.receivingCode).length,1,'One reviewed receiving code must identify one requirement.');assert.equal(requirement.code,context.receivingCode);assert.equal(requirement.credits,3);assert.equal(requirement.institutionalOnly,false);
  // Preserve any existing currency rules. A newly discovered requirement-specific
  // rule requires its own reviewed placement rather than being silently omitted.
  assert.equal(requirement.transferRecencyYears,undefined);
  const sources=context.sourceIds.map(id=>program.sources.find(source=>source.id===id));assert(sources.every(Boolean));
  const [ledgerSource,metadataSource,guidelineSource,agreementSource]=sources;
  for(const source of sources){assert.equal(source.kind,'university');const url=new URL(source.url);assert.equal(url.protocol,'https:');assert.equal(url.hostname,'marketing-api-gateway.wgu.edu');current(source.checked||source.checkedOn,asOf);assert.equal(source.scope.schoolName,kit.school.name);assert.equal(source.scope.catalogYear,context.catalog);assert.equal(source.scope.level,'bachelor');assert.equal(source.scope.modality,'online');if(source.sha256)assert.equal(source.sha256,retainedCaptures[source.capture]?.sha256);if(source.sourceContentHash)assert.equal(source.sourceContentHash,'sha256:'+retainedCaptures[source.capture]?.sha256);}
  for(const source of sources.slice(0,3)){assert.equal(source.scope.programId,context.programId);assert.equal(source.scope.programCode,context.programCode);assert.equal(source.scope.creditSystem,'competency-unit');}
  assert.equal(agreementSource.provider,'Sophia');assert.equal(agreementSource.programId,context.programId);assert.equal(agreementSource.catalogTerm,context.catalog);assert.equal(agreementSource.agreementId,context.agreementId);assert.equal(agreementSource.agreementRecordVersion,context.agreementVersion);assert.equal(agreementSource.published,true);assert.equal(agreementSource.approvalStatus,'APPROVED');
  const [ledger,metadata,guidelines,agreement]=await Promise.all(sources.map(source=>capture(source.capture)));
  const officialCourse=ledger.json.flatMap(row=>row.courses||[]).find(row=>row.courseCode===requirement.code&&row.programCode===context.programCode&&row.catalogTerm===context.catalog);assert(officialCourse);assert.equal(Number(officialCourse.competencyUnits),3);assert.equal(officialCourse.courseName,requirement.title);
  const officialProgram=metadata.json.find(row=>row.id===context.programId);assert(officialProgram);assert.equal(officialProgram.pamsProgramCode,context.programCode);assert.equal(officialProgram.inactiveProgram,0);assert.equal(officialProgram.approvalStatus,'Approved');assert(officialProgram.programName.includes(context.catalog.slice(4)+'-'+context.catalog.slice(0,4)));
  const rules=guidelines.json.filter(row=>row.PAMS_bannerCode===context.receivingCode&&JSON.parse(row.programs).includes(context.programId));assert(rules.length&&!rules.some(row=>row.transferArea==='Non-Transferable'));
  assert.equal(agreement.json.id,context.agreementId);assert.equal(agreement.json.recordVersion,context.agreementVersion);assert.equal(agreement.json.published,true);assert.equal(agreement.json.status,'APPROVED');assert(JSON.parse(agreement.json.agreementPrograms).includes(context.programId));
  const pathway=agreement.json.agreementPathways.find(row=>row.id===context.pathwayId&&row.pamsBannerCode===context.receivingCode),mapping=pathway?.pathwayMappings.find(row=>row.id===context.mappingId);assert(mapping);assert.equal(mapping.program.id,context.programId);assert.equal(mapping.program.pamsProgramCode,context.programCode);
  const facts=identityFor(identityBundle,context.sourceCode,asOf),providerCode=expectedIdentities[context.sourceCode].providerCode;
  assert(!/&|\+|\b(?:and|both|combination|at least)\b/i.test(mapping.partnerCourse));assert(mapping.partnerCourse.includes(providerCode+' ('+context.sourceCode+')'),'The receiving record must bind the exact current provider code and ACE ID.');
  const quote=JSON.stringify(mapping);assert(agreement.text.includes(quote),'Quote must remain in the actual retained receiving capture.');
  const rowId='sophia-'+context.sourceCode.toLowerCase()+'-to-'+context.receivingCode.toLowerCase()+'-'+context.slug,optionId='wgu-'+context.programCode.toLowerCase()+'-'+context.sourceCode.toLowerCase()+'-'+context.receivingCode.toLowerCase();
  const gradeSources=facts.identitySourceIds.filter(id=>identityBundle.sources.some(source=>renamedSophiaSource(source.id)===id&&source.kind==='ace'));assert(gradeSources.length);
  const conditionId='wgu-retained-sophia-exact-'+context.programCode.toLowerCase()+'-'+context.catalog;
  const row={id:rowId,provider:'Sophia',code:context.sourceCode,identity:facts,status:'published',credits:3,creditSystem:'competency-unit',receivingCode:requirement.code,receivingTitle:requirement.title,sourceIds:[agreementSource.id],evidence:'published',evidenceType:'official-receiving-school-equivalency',creditOrigin:'alternative',sourceType:'alternative',conditionSourceIds:[metadataSource.id],mappingChecked:agreementSource.checked||agreementSource.checkedOn,mappingReviewId:retainedSophiaReceivingReviewId,universityMapRecord:{programId:context.programId,catalogTerm:context.catalog,agreementId:context.agreementId,agreementRecordVersion:context.agreementVersion,pathwayId:pathway.id,pathwayRecordVersion:pathway.recordVersion,mappingId:mapping.id,mappingRecordVersion:mapping.recordVersion},extra:{minScore:70,minScoreSourceIds:gradeSources},conditionIds:[conditionId,'wgu-one-original-source-course-may-satisfy'],quotes:[{sourceId:agreementSource.id,text:quote}],scope:{programs:[context.slug],catalogs:[context.catalog],levels:['bachelor'],modalities:['online']},placements:{[context.slug]:{optionId}}};
  const next=clone(programs.find(item=>item.slug===program.slug)||program),target=next.requirements.find(item=>item.id===requirement.id),existing=list(target.optionRows);
  if(target.optionRows!==undefined)target.optionRows=existing.includes(rowId)?existing:[...existing,rowId];
  next.modelSourceIds=[...new Set([...list(next.modelSourceIds),...facts.identitySourceIds,...facts.recommendationPeriodSourceIds])];
  const existingProgram=programs.findIndex(item=>item.slug===next.slug);if(existingProgram<0)programs.push(next);else programs[existingProgram]=next;rows.push(row);claims.push({...clone(context),receivingCredits:3,receivingCreditSystem:'competency-unit',originalSourceCredits:3,originalSourceCreditSystem:'semester',receivingCapture:{path:agreement.path,sha256:agreement.sha256,fetchedAt:agreement.metadata.fetchedAt,reviewedSourceDate:agreementSource.checked||agreementSource.checkedOn},identityReviewedOn:facts.identityCheckedOn,sourceVersion:facts.courseVersion,conditionId,condition:`This exact published match applies only to ${context.programCode} catalog ${context.catalog}, program ${context.programId}. Transfer credit must be received before the student's initial WGU term; personal transcript evaluation and the program's source-currency policies remain applicable.`});
 }
 const conditionLibrary=Object.fromEntries(claims.map(claim=>[claim.conditionId,claim.condition]));
 return {review:{id:retainedSophiaReceivingReviewId,checkedOn:'2026-11-29',asOf,originalNetworkRetrievalPerformed:false,freshReceivingFetchClaimed:false,sourceApprovalDecisions:0,publicationDecisions:0,studentCreditsAwarded:0,scope:contexts.length+' separately reviewed program/catalog receiving placements; source identities are independently reusable and no Liberty receiving award is inherited.',identityCaptures,receivingCaptures:[...cache.values()].sort((a,b)=>a.path.localeCompare(b.path)).map(({path,sha256,metadata})=>({path,sha256,url:metadata.url,fetchedAt:metadata.fetchedAt})),claims},rows,programs,conditionLibrary};
}

/** Independently audit the rows owned by the established WGU generators.
 * Review IDs, condition IDs and option IDs belong to those writers; exact
 * source/model/map identities, quantities, version and score cannot differ. */
export async function verifyRetainedSophiaCanonicalClaims(input={}){
 const proof=await buildRetainedSophiaReceivingReview(input),{kit,identityBundle}=input;
 const {compileProgram}=await import('./pathway-factory/compile.mjs'),claims=[];
 for(const context of input.contexts||retainedSophiaReceivingContexts){
  const program=kit.programs.find(item=>item.slug===context.slug),requirement=program.requirements.find(item=>item.id===context.requirementId);
  const candidates=kit.equivalencies.equivalencies.filter(row=>row.provider==='Sophia'&&row.code===context.sourceCode&&row.receivingCode===context.receivingCode&&list(row.scope?.programs).includes(context.slug));
  assert.equal(candidates.length,1,'Exactly one canonical receiving row is required for '+context.slug+'/'+context.sourceCode);
  const row=candidates[0],expected=proof.rows.find(item=>item.scope.programs[0]===context.slug&&item.code===context.sourceCode&&item.receivingCode===context.receivingCode);
  for(const field of ['provider','code','status','credits','creditSystem','receivingCode','receivingTitle','evidence','evidenceType','creditOrigin'])assert.deepEqual(row[field],expected[field],'The canonical receiving fact changed: '+context.slug+'/'+field);
  assert.deepEqual(row.scope.programs,[context.slug]);assert.notEqual(row.scope.all,true);assert.deepEqual(row.sourceIds,[context.sourceIds[3]]);
  assert.deepEqual(row.universityMapRecord,expected.universityMapRecord,'The exact agreement/program/catalog/pathway/mapping records must be retained.');
  assert.equal(row.mappingChecked,expected.mappingChecked);assert.equal(typeof row.mappingReviewId,'string');assert(row.mappingReviewId.length);
  assert(row.conditionIds?.includes('wgu-one-original-source-course-may-satisfy'));assert(row.conditionSourceIds?.includes(context.sourceIds[1]));
  const model=compileProgram(kit,program),compiledRequirement=model.requirements.find(item=>item.id===requirement.id),options=compiledRequirement.options.filter(option=>option.provider==='Sophia'&&option.code===context.sourceCode);
  assert.equal(options.length,1,'The canonical source must compile once.');const option=options[0],facts=identityFor(identityBundle,context.sourceCode,input.asOf||'2026-11-29');
  for(const field of ['sourceCredits','sourceCreditSystem','sourceUpper','courseVersion','recommendationStart','recommendationEnd','identityReviewId','identityCheckedOn','providerCourseCode','providerCoursePassingPercent'])assert.deepEqual(option[field],facts[field],'The actual compiled original identity must retain '+field);
  assert.deepEqual(option.identitySourceIds,facts.identitySourceIds);assert.deepEqual(option.sourceCreditVerification,facts.sourceCreditVerification);assert.equal(option.minScore,70);assert.deepEqual(option.minScoreSourceIds,expected.extra.minScoreSourceIds);assert.notEqual(option.upper,true);
  assert.equal(option.credits,3);assert.equal(option.creditSystem,'competency-unit');assert.equal(option.receivingCode,context.receivingCode);assert.deepEqual(option.universityMapRecord,expected.universityMapRecord);
  claims.push({modelId:model.id,programId:context.programId,catalog:context.catalog,requirementId:requirement.id,receivingCode:context.receivingCode,sourceCode:context.sourceCode,canonicalRowId:row.id,optionId:option.id,mappingReviewId:row.mappingReviewId,originalCredits:option.sourceCredits,originalCreditSystem:option.sourceCreditSystem,receivingCredits:option.credits,receivingCreditSystem:option.creditSystem,sourceVersion:option.courseVersion,minimumPassingScore:option.minScore,receivingCheckedOn:row.mappingChecked});
 }
 return {...proof,canonicalClaims:claims};
}

/** Audit the complete current generator fanout with the same independent facts. */
export async function verifyAllRetainedSophiaCanonicalClaims(input={}){
 return verifyRetainedSophiaCanonicalClaims({...input,contexts:discoverRetainedSophiaReceivingContexts(input.kit)});
}

if(isMain(import.meta)){
 assert.deepEqual(process.argv.slice(2),['--check'],'Use --check for this read-only receiving audit. Established WGU writers own canonical records.');
 const kit=await loadKit('content/pathway-kits/wgu'),identityBundle=JSON.parse(await readFile(resolve(root,'content/reuse/wgu-sophia-provider-identities.json'),'utf8'));
 const result=await verifyAllRetainedSophiaCanonicalClaims({kit,identityBundle});
 console.log(JSON.stringify({review:result.review.id,canonicalReceivingClaims:result.canonicalClaims.length,retainedSchoolCaptures:result.review.receivingCaptures.length,independentIdentityCaptures:result.review.identityCaptures.length,sourceCodes:[...new Set(result.canonicalClaims.map(row=>row.sourceCode))],newNetworkRequests:0,publicationDecisions:0,studentCreditsAwarded:0}));
}
