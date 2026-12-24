import { readFile, writeFile, mkdir, readdir, cp, rm } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import {build as bundleModules,transform as transformModule} from 'esbuild';
import ProviderOffers from '../dist/provider-offers.js';
import { execFileSync } from 'node:child_process';
import { buildCreditSourceDiscovery } from '../server/credit-source-discovery.mjs';
const root = resolve(import.meta.dirname,'..');
const output = resolve(root,'outputs/site');
execFileSync(process.execPath,[resolve(root,'scripts/build-community-starters.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-plan-starters.mjs'),'--check'],{cwd:root,stdio:'inherit'});
const studentOffers=JSON.parse(await readFile(resolve(root,'content/monetization/student-offers.json'),'utf8'));ProviderOffers.configure(studentOffers);await writeFile(resolve(root,'dist/data/student-offers.json'),JSON.stringify(studentOffers,null,2)+'\n');
execFileSync(process.execPath,[resolve(root,'scripts/course-assessment-reviews.mjs'),'--check'],{cwd:root,stdio:'inherit'});
const types = {html:'text/html; charset=utf-8',js:'application/javascript; charset=utf-8',mjs:'application/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json; charset=utf-8',svg:'image/svg+xml',ico:'image/vnd.microsoft.icon',woff2:'font/woff2',csv:'text/csv; charset=utf-8',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',txt:'text/plain; charset=utf-8',xml:'application/xml; charset=utf-8',webp:'image/webp',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png'};
execFileSync(process.execPath,[resolve(root,'scripts/reviewed-course-identities.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/clep-reviewed-provider-identities.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/umpi-transfer-evidence.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/umpi-public-receiving.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/upi-course-catalog.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/cli-course-catalog.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/tesu-upi-maps.mjs'),'--check-kit'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/tesu-course-eligibility.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/tesu-course-placements.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/tesu-receiving-additions.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/tesu-accounting-notices.mjs'),'--check'],{cwd:root,stdio:'inherit'});
// New business editions and their context must remain reproducible from exact
// primary bodies, prerequisite reviews and independently dated price evidence.
for(const script of ['tesu-business-programs.mjs','tesu-general-management-program.mjs','tesu-business-metadata.mjs']){
  execFileSync(process.execPath,[resolve(root,'scripts',script),'--check'],{cwd:root,stdio:'inherit'});
}
// New cohorts stay reproducible from their independent source reviews. These
// checks cannot approve a draft or replace the publication assessment below.
execFileSync(process.execPath,[resolve(root,'scripts/liberty-psychology-cognates-2026-11-27.mjs'),'--check','--apply-shared'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/liberty-psychology-cognate-rates-2026-11-27.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/liberty-psychology-cognates-fit-2026-11-27.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/liberty-business-source-freshness-2026-11-27.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/apus-associate-baselines-2026-11-27.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/phoenix-graduate-metadata.mjs'),'--check','--apply-rates'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/degree-expansion-links-2026-11-27.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/wgu-study-expansion.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/liberty-current-evidence.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-plan-estimate-rates.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-liberty-shared-awards.mjs'),'--check'],{cwd:root,stdio:'inherit'});
buildCreditSourceDiscovery(JSON.parse(await readFile(resolve(root,'dist/data/credit-sources.json'),'utf8')));
execFileSync(process.execPath,[resolve(root,'scripts/add-liberty-official-mappings.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/add-tesu-official-mappings.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/add-tesu-prerequisites.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/add-liberty-cli-awards.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/liberty-cli-religion-awards.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/add-snhu-transfer-evidence.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-liberty-named-awards.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/import-tesu-accounting.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/import-tesu-finance.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/import-tesu-psychology.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/import-tesu-english.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/import-tesu-liberal-studies.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/import-gcu-curriculum.mjs'),'--check'],{cwd:root,stdio:'inherit'});
// WGU programs authored from captured WGU public API records must still match their captures.
execFileSync(process.execPath,[resolve(root,'scripts/wgu-agreement-ledgers.mjs'),'--check'],{cwd:root,stdio:['ignore','ignore','inherit']});
// Independent provider identities and each exact WGU agreement batch are reproducible from retained captures.
for(const script of ['wgu-promote-sophia-identities.mjs','wgu-data-analytics-identities.mjs','wgu-data-analytics.mjs','wgu-cloud-network.mjs']){
  execFileSync(process.execPath,[resolve(root,'scripts',script),'--check'],{cwd:root,stdio:['ignore','ignore','inherit']});
}
execFileSync(process.execPath,[resolve(root,'scripts/wgu-sophia-retained-receiving-review.mjs'),'--check'],{cwd:root,stdio:['ignore','ignore','inherit']});
execFileSync(process.execPath,[resolve(root,'scripts/wgu-mba-family.mjs'),'--check'],{cwd:root,stdio:['ignore','ignore','inherit']});
execFileSync(process.execPath,[resolve(root,'scripts/wgu-msml.mjs'),'--check'],{cwd:root,stdio:['ignore','ignore','inherit']});
execFileSync(process.execPath,[resolve(root,'scripts/tesu-international-business-2026-12-05.mjs'),'--check'],{cwd:root,stdio:['ignore','ignore','inherit']});
execFileSync(process.execPath,[resolve(root,'scripts/wgu-current-ledger-residency.mjs'),'--check'],{cwd:root,stdio:['ignore','ignore','inherit']});
// Pathway Factory: published school kits (content/pathway-kits/*/school.json "publish") are the source of their content/curricula documents.
execFileSync(process.execPath,[resolve(root,'scripts/pathway-factory/compile.mjs'),'--publish','--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-curriculum-registry.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-research-references.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-academic-registry.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-pathway-quality-report.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-plan-expansion-queue.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-plan-library-index.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-savings-assessment.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-plan-course-index.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/catalog-plan-identities.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/provider-directory-discovery.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-provider-coverage-report.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-transfer-maximization-report.mjs'),'--check','--fail-on-improvement'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-research-priorities.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-school-research-batch.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-coach-index.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-doctoral-programs.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-college-rankings.mjs'),'--check'],{cwd:root,stdio:'inherit'});
// Regional accreditation gate: every shown school must have an active ACCJC, HLC, MSCHE, NECHE, NWCCU, SACSCOC or WSCUC record.
execFileSync(process.execPath,[resolve(root,'scripts/build-accreditation-gate.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-school-reputation.mjs'),'--check'],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/build-public-site.mjs')],{cwd:root,stdio:'inherit'});
execFileSync(process.execPath,[resolve(root,'scripts/apply-brand-system.mjs')],{cwd:root,stdio:'inherit'});
const assets = {};
async function walk(path) {
  for (const entry of await readdir(path,{withFileTypes:true})) {
    const full=resolve(path,entry.name);
    if (entry.isDirectory()) {await walk(full);continue;}
    const ext=entry.name.split('.').pop();assert(types[ext],`Unsupported static asset: ${entry.name}`);
    const bytes=await readFile(full),binary=['webp','jpg','jpeg','png','ico','xlsx','woff2'].includes(ext),key='/'+relative(resolve(root,'dist'),full).replaceAll('\\','/');
    const gzip=ext==='json'&&bytes.length>1024,compressed=gzip?gzipSync(bytes,{level:9}):null;
    assets[key]={body:gzip?compressed.toString('base64'):bytes.toString(binary?'base64':'utf8'),...(gzip?{encoding:'gzip-base64'}:binary?{encoding:'base64'}:{}),type:types[ext],etag:(gzip?'W/':'')+'"'+createHash('sha256').update(bytes).digest('hex').slice(0,24)+'"'};
  }
}
await walk(resolve(root,'dist'));
const api=(await readFile(resolve(root,'server/community.mjs'),'utf8')).replace('export async function handleCommunity','async function handleCommunity');
assert(!/^import\s/m.test(api),'Bundle new API imports explicitly before building');
const postgresPortal=(await readFile(resolve(root,'server/portal-postgres.mjs'),'utf8')).replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
const portal=(await readFile(resolve(root,'server/portal.mjs'),'utf8')).replace(/^import .*;\n/gm,'').replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
const transcriptImport=(await readFile(resolve(root,'server/transcript-import.mjs'),'utf8')).replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
assert(!/^import\s/m.test(transcriptImport),'Bundle transcript imports explicitly before building');
const auth=(await readFile(resolve(root,'server/auth.mjs'),'utf8')).replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
assert(!/^import\s/m.test(portal+auth),'Bundle new auth and portal imports explicitly before building');
const catalogApi=(await readFile(resolve(root,'server/catalog.mjs'),'utf8')).replace(/^export\s+(?=function)/gm,'');
const curriculumApi=(await readFile(resolve(root,'server/curriculum-discovery.mjs'),'utf8')).replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
assert(!/^import\s/m.test(curriculumApi),'Bundle curriculum imports explicitly before building');
const curriculumBundle='const {handleCurriculumDiscovery}=(()=>{\n'+curriculumApi+'\nreturn {handleCurriculumDiscovery};\n})();\n';
const collegeApi=(await readFile(resolve(root,'server/college-access.mjs'),'utf8')).replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
const degreeIdentityApi=(await readFile(resolve(root,'server/degree-identity.mjs'),'utf8')).replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
const researchReferencesApi=(await readFile(resolve(root,'server/research-references.mjs'),'utf8')).replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
assert(!/^import\s/m.test(researchReferencesApi),'Bundle research reference imports explicitly before building');
const creditSourceDiscoveryApi=(await readFile(resolve(root,'server/credit-source-discovery.mjs'),'utf8')).replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
assert(!/^import\s/m.test(creditSourceDiscoveryApi),'Bundle credit source discovery imports explicitly before building');
const academicPlannerSource=await readFile(resolve(root,'dist/planner.js'),'utf8');
const assessmentSource=await readFile(resolve(root,'dist/course-assessment.js'),'utf8');
const assessmentBundle='const TemplateCourseAssessment=(()=>{const module={exports:{}};const exports=module.exports;\n'+assessmentSource+'\nreturn module.exports;})();\n';
const academicPlannerBundle=assessmentBundle+'const TemplateAcademicPlanner=(()=>{const module={exports:{}};const exports=module.exports;const require=name=>{if(name==="./course-assessment.js")return TemplateCourseAssessment;throw new Error("Unsupported planner dependency.");};\n'+academicPlannerSource+'\nreturn module.exports;})();\n';
const programCatalogSource=await readFile(resolve(root,'dist/program-catalog.js'),'utf8');
const programCatalogBundle='const TemplateProgramCatalog=(()=>{const module={exports:{}};const exports=module.exports;const require=name=>{if(name==="./planner.js")return TemplateAcademicPlanner;throw new Error("Unsupported catalog dependency.");};\n'+programCatalogSource+'\nreturn module.exports;})();\n';
const academicApi=(await readFile(resolve(root,'server/template-academic.mjs'),'utf8')).replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
assert(!/^import\s/m.test(academicApi),'Bundle academic validator imports explicitly before building');
const aiConnectionsApiSource=(await readFile(resolve(root,'server/ai-connections.mjs'),'utf8')).replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
assert(!/^import\s/m.test(aiConnectionsApiSource),'Bundle AI connection imports explicitly before building');
const coverageApi=(await readFile(resolve(root,'server/academic-coverage.mjs'),'utf8')).replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
assert(!/^import\s/m.test(coverageApi),'Bundle academic coverage imports explicitly before building');
const growthApi=(await readFile(resolve(root,'server/growth-metrics.mjs'),'utf8')).replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
assert(!/^import\s/m.test(growthApi),'Bundle growth metrics imports explicitly before building');
const coachApiSource=(await readFile(resolve(root,'server/coach.mjs'),'utf8')).replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
assert(!/^import\s/m.test(coachApiSource),'Bundle coach imports explicitly before building');
const leadsApiSource=(await readFile(resolve(root,'server/leads.mjs'),'utf8')).replace(/^export\s+(?=(?:async\s+)?function|const)/gm,'');
assert(!/^import\s/m.test(leadsApiSource)&&!/^export\s/m.test(leadsApiSource),'Bundle lead imports explicitly before building');
const leadsBundle='const {handleLeads,pruneLeads,isLeadsPath}=(()=>{\n'+leadsApiSource+'\nreturn {handleLeads,pruneLeads,isLeadsPath};\n})();\n';
const coachBundle='const {handleCoach,pruneCoach}=(()=>{\n'+coachApiSource+'\nreturn {handleCoach,pruneCoach};\n})();\n';
const growthBundle='const {handleGrowthMetrics,pruneGrowthMetrics,recordGrowthEvent}=(()=>{\n'+growthApi+'\nreturn {handleGrowthMetrics,pruneGrowthMetrics,recordGrowthEvent};\n})();\n';
const emailApi=(await readFile(resolve(root,'server/email.mjs'),'utf8')).replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
assert(!/^import\s/m.test(emailApi),'Bundle email imports explicitly before building');
const emailBundle='const {sendEmail,emailSettings,validEmailAddress}=(()=>{\n'+emailApi+'\nreturn {sendEmail,emailSettings,validEmailAddress};\n})();\n';
const alertsApi=(await readFile(resolve(root,'server/plan-alerts.mjs'),'utf8')).replace(/^import \{ sendEmail, emailSettings, validEmailAddress \} from '\.\/email\.mjs';\n/m,'').replace(/^import \{faviconLinks\} from '\.\/site-icons\.mjs';\n/m,'').replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
assert(!/^import\s/m.test(alertsApi),'Bundle plan alert imports explicitly before building');
const alertsBundle='const {handlePlanAlerts,runPlanAlerts,removePlanAlerts}=(()=>{\n'+alertsApi+'\nreturn {handlePlanAlerts,runPlanAlerts,removePlanAlerts};\n})();\n';
const planEmailFollowupApi=(await readFile(resolve(root,'server/plan-email-followups.mjs'),'utf8')).replace(/^import \{sendEmail,emailSettings\} from '\.\/email\.mjs';\n/m,'').replace(/^import \{faviconLinks\} from '\.\/site-icons\.mjs';\n/m,'').replace(/^export const planEmailFollowupInternals=.*\n/m,'').replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
assert(!/^import\s/m.test(planEmailFollowupApi)&&!/^export\s/m.test(planEmailFollowupApi),'Bundle plan email follow-up imports explicitly before building');
const planEmailFollowupBundle='const {handlePlanEmailFollowups,enqueuePlanEmailFollowups,cancelPlanEmailFollowups,runPlanEmailFollowups,prunePlanEmailFollowups,isPlanEmailFollowupPath}=(()=>{\n'+planEmailFollowupApi+'\nreturn {handlePlanEmailFollowups,enqueuePlanEmailFollowups,cancelPlanEmailFollowups,runPlanEmailFollowups,prunePlanEmailFollowups,isPlanEmailFollowupPath};\n})();\n';
const planEmailApi=(await readFile(resolve(root,'server/plan-email.mjs'),'utf8')).replace(/^import \{sendEmail,emailSettings,validEmailAddress\} from '\.\/email\.mjs';\n/m,'').replace(/^import \{faviconLinks\} from '\.\/site-icons\.mjs';\n/m,'').replace(/^import \{enqueuePlanEmailFollowups,cancelPlanEmailFollowups,prunePlanEmailFollowups\} from '\.\/plan-email-followups\.mjs';\n/m,'').replace(/^export const planEmailInternals=.*\n/m,'').replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
assert(!/^import\s/m.test(planEmailApi)&&!/^export\s/m.test(planEmailApi),'Bundle plan email imports explicitly before building');
const planEmailBundle='const {handlePlanEmail,prunePlanEmail,isPlanEmailPath}=(()=>{\n'+planEmailApi+'\nreturn {handlePlanEmail,prunePlanEmail,isPlanEmailPath};\n})();\n';
const researchJobs=(await readFile(resolve(root,'server/research-jobs.mjs'),'utf8')).replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
const templateApi=(await readFile(resolve(root,'server/template-research.mjs'),'utf8')).replace(/^import .*;\n/gm,'').replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
assert(!/^import\s/m.test(collegeApi+templateApi),'Bundle college and template imports explicitly before building');
const publicCacheApi=(await readFile(resolve(root,'server/public-community-cache.mjs'),'utf8')).replace(/^export\s+(?=(?:async\s+)?function)/gm,'');
assert(!/^import\s/m.test(publicCacheApi),'Bundle public cache imports explicitly before building');
const publicCacheBundle='const {publicCommunityCache}=(()=>{'+publicCacheApi+'\nreturn {publicCommunityCache};})();\n';
const starterService=(await bundleModules({entryPoints:[resolve(root,'server/plan-starters.mjs')],bundle:true,platform:'browser',target:'es2022',write:false,legalComments:'none',format:'iife',globalName:'PlanStartersModule'})).outputFiles[0].text;
const starterServiceESM=(await bundleModules({entryPoints:[resolve(root,'server/plan-starters.mjs')],bundle:true,platform:'browser',target:'es2022',write:false,legalComments:'none',format:'esm'})).outputFiles[0].text;
const managedStarterLoader=starterService+'\nasync function loadStarterModule(){return PlanStartersModule;}\n';
const nativeStarterLoader='async function loadStarterModule(){return import("./plan-starters.mjs");}\n';
const handler=(await readFile(resolve(root,'worker/index.mjs'),'utf8')).replace(/^import .*;\n/gm,'');
const iconMetadata=(await readFile(resolve(root,'server/site-icons.mjs'),'utf8')).replace(/^export\s+(?=const)/gm,'');
// School page map for legacy /school.html 301s (built by build-public-site from the same rules as rankings).
const schoolPageLinksApi=(await readFile(resolve(root,'scripts/school-page-links.mjs'),'utf8')).replace(/^export\s+(?=(?:const|function))/gm,'');
assert(!/^(?:import|export)\s/m.test(schoolPageLinksApi),'Bundle school page link imports explicitly before building');
const schoolPageData=JSON.parse(await readFile(resolve(root,'dist/data/school-pages.json'),'utf8'));
const schoolPagesBundle='const {legacySchoolRedirect}=(()=>{'+schoolPageLinksApi+'\nreturn {legacySchoolRedirect};})();\nconst schoolPageIndex='+JSON.stringify({keys:schoolPageData.keys})+';\n';
const transferRedirectApi=(await readFile(resolve(root,'scripts/transfer-redirects.mjs'),'utf8')).replace(/^export\s+(?=(?:const|function))/gm,'');
assert(!/^(?:import|export)\s/m.test(transferRedirectApi),'Bundle transfer redirect imports explicitly before building');
const transferRedirectData=JSON.parse(await readFile(resolve(root,'dist/data/transfer-redirects.json'),'utf8'));
const transferRedirectBundle='const {transferRedirectTarget}=(()=>{'+transferRedirectApi+'\nreturn {transferRedirectTarget};})();\nconst transferRedirectIndex='+JSON.stringify(transferRedirectData)+';\n';
const core=iconMetadata+'\n'+schoolPagesBundle+transferRedirectBundle+api+'\n'+postgresPortal+'\n'+portal+'\n'+transcriptImport+'\n'+auth+'\n'+catalogApi+'\n'+curriculumBundle+'\n'+collegeApi+'\n'+degreeIdentityApi+'\n'+researchReferencesApi+'\n'+creditSourceDiscoveryApi+'\n'+academicPlannerBundle+programCatalogBundle+academicApi+'\n'+aiConnectionsApiSource+'\n'+researchJobs+'\n'+templateApi+'\n'+publicCacheBundle+'\n'+coverageApi+'\n'+growthBundle+'\n'+coachBundle+'\n'+emailBundle+'\n'+alertsBundle+planEmailFollowupBundle+planEmailBundle+'\n'+leadsBundle;
// Keep business tooling out of the student entry module. The managed archive
// remains self-contained; Cloudflare receives an actual lazy ES module.
const businessBuild={entryPoints:[resolve(root,'server/owner-business.mjs')],bundle:true,platform:'browser',target:'es2022',write:false,legalComments:'none'};
const businessESM=(await bundleModules({...businessBuild,format:'esm'})).outputFiles[0].text;
const businessInline=(await bundleModules({...businessBuild,format:'iife',globalName:'OwnerBusinessModule'})).outputFiles[0].text;
const managedOwnerLoader=businessInline+'\nasync function loadOwnerModule(){return OwnerBusinessModule;}\n';
const nativeOwnerLoader='async function loadOwnerModule(){return import("./owner-business.mjs");}\n';
const learningBuild={entryPoints:[resolve(root,'server/learning-workspace.mjs')],bundle:true,platform:'browser',target:'es2022',write:false,legalComments:'none'};
const learningESM=(await bundleModules({...learningBuild,format:'esm'})).outputFiles[0].text;
const learningInline=(await bundleModules({...learningBuild,format:'iife',globalName:'LearningWorkspaceModule'})).outputFiles[0].text;
const managedLearningLoader=learningInline+'\nasync function loadLearningModule(){return LearningWorkspaceModule;}\n';
const nativeLearningLoader='async function loadLearningModule(){return import("./learning-workspace.mjs");}\n';
const source=core+managedOwnerLoader+managedLearningLoader+managedStarterLoader+'const assets='+JSON.stringify(assets)+';\n'+handler;
await rm(output,{recursive:true,force:true});
await mkdir(resolve(output,'dist/server'),{recursive:true});await mkdir(resolve(output,'.openai'),{recursive:true});
await writeFile(resolve(output,'dist/server/index.js'),source);
await cp(resolve(root,'.openai/hosting.json'),resolve(output,'.openai/hosting.json'));
await cp(resolve(root,'drizzle'),resolve(output,'drizzle'),{recursive:true});
// Owner-controlled Cloudflare deployment uses native asset storage instead of
// embedding the entire public website in every Worker module.
const cloudflareOutput=resolve(root,'outputs/cloudflare');
await rm(cloudflareOutput,{recursive:true,force:true});await mkdir(cloudflareOutput,{recursive:true});
// Store each public asset's MIME type as an index into a shared table. This
// keeps additional plan pages from repeating the same MIME strings in the
// Worker bundle. The shared request handler receives the same lookup objects.
const assetTypes=[...new Set(Object.values(assets).map(asset=>asset.type))];
const assetTypeIds=new Map(assetTypes.map((type,id)=>[type,id]));
const nativeAssets=Object.entries(assets).map(([path,{type,etag}])=>[path,assetTypeIds.get(type),etag]);
const nativeManifest='const assetTypes='+JSON.stringify(assetTypes)+';\n'+
  'const assets=Object.fromEntries('+JSON.stringify(nativeAssets)+
  '.map(([path,typeId,etag])=>[path,{type:assetTypes[typeId],etag,external:true}]));\n';
// Compact the shared code in the generated native module while preserving the
// named runtime boundaries used by the asset manifest and lazy services.
const nativeCore=(await transformModule(core,{target:'es2022',minifyWhitespace:true,legalComments:'inline'})).code;
const nativeSource=nativeCore+nativeOwnerLoader+nativeLearningLoader+nativeStarterLoader+nativeManifest+handler;
await mkdir(resolve(cloudflareOutput,'runtime'),{recursive:true});
await writeFile(resolve(cloudflareOutput,'runtime/worker.mjs'),nativeSource);
await writeFile(resolve(cloudflareOutput,'runtime/owner-business.mjs'),businessESM);
await writeFile(resolve(cloudflareOutput,'runtime/learning-workspace.mjs'),learningESM);
await writeFile(resolve(cloudflareOutput,'runtime/plan-starters.mjs'),starterServiceESM);
await writeFile(resolve(cloudflareOutput,'runtime/staging.mjs'),(await readFile(resolve(root,'worker/staging.mjs'),'utf8')).replace("'../outputs/cloudflare/runtime/worker.mjs'","'./worker.mjs'"));
await cp(resolve(root,'dist'),resolve(cloudflareOutput,'public'),{recursive:true});
const module=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
assert.equal(typeof module.default?.fetch,'function');
for (const path of ['/','/portal.html','/account.html','/saved.html','/degree-audit.html','/template-import.html','/resources/','/blog/','/sitemap.xml','/robots.txt','/llms.txt','/transfer-credit-benchmark/','/credit-matcher/','/community.html','/request-plan.html','/admin.html','/coverage.html','/data/school-insights.json','/data/community-templates.json','/data/curriculum-registry.json']) {
  const response=await module.default.fetch(new Request('https://degreepath.test'+path),{},{});assert.equal(response.status,200,path);
}
const authStatus=await module.default.fetch(new Request('https://degreepath.test/api/auth/status'),{},{});assert.equal(authStatus.status,200);assert.equal((await authStatus.json()).configured,false);
const membershipStatus=await module.default.fetch(new Request('https://degreepath.test/api/membership/status'),{},{});assert.equal(membershipStatus.status,200);const membershipPayload=await membershipStatus.json();assert.equal(membershipPayload.authenticated,false);assert.equal(membershipPayload.active,false);assert.equal(membershipPayload.paymentsEnabled,false);assert.equal(membershipPayload.checkoutAvailable,false);
for(const [path,method] of [['/api/leads/status','GET'],['/api/school-inquiries','POST'],['/api/plan-review/requests','POST'],['/api/admin/school-inquiries','GET'],['/api/admin/plan-review-requests','GET']]){const leadsOff=await module.default.fetch(new Request('https://degreepath.test'+path,{method}),{},{});if(path.endsWith('/status')){assert.equal(leadsOff.status,200,path);assert.deepEqual(await leadsOff.json(),{enabled:false},'The leads status only says the features are off: '+path);}else assert.equal(leadsOff.status,404,'School inquiries and plan review must not exist unless their flag is 1: '+path);}
for(const path of ['/api/coach/status','/api/coach/ask','/api/coach/feedback']){const coachOff=await module.default.fetch(new Request('https://degreepath.test'+path,{method:path.endsWith('status')?'GET':'POST'}),{},{});if(path.endsWith('/status')){assert.equal(coachOff.status,200,path);assert.deepEqual(await coachOff.json(),{enabled:false},'The coach status only says the coach is off: '+path);}else assert.equal(coachOff.status,404,'The coach must not exist unless COACH_ENABLED is 1: '+path);}
for(const path of ['/plan-review/','/plan-review']){const reviewOff=await module.default.fetch(new Request('https://degreepath.test'+path),{},{});assert.equal(reviewOff.status,404,'The Plan review page must not exist unless PLAN_REVIEW_ENABLED is 1: '+path);}
for(const [path,method]of [['/api/alerts/subscriptions','GET'],['/api/alerts/subscriptions','POST'],['/api/alerts/unsubscribe?token=x','GET'],['/api/alerts/unsubscribe?token=x','POST']]){const alertsOff=await module.default.fetch(new Request('https://degreepath.test'+path,{method}),{},{});assert.equal(alertsOff.status,404,'Email alerts must not exist unless EMAIL_ALERTS_ENABLED is 1: '+method+' '+path);}
const missingDb=await module.default.fetch(new Request('https://degreepath.test/api/community/session'),{},{});assert.equal(missingDb.status,503);
for(const [path,location] of [['/school.html','/schools/'],['/school.html?school=gcu','/schools/grand-canyon-university/'],['/school.html?school=Liberty%20University','/schools/liberty-university/'],['/school.html?school=wgu','/schools/western-governors-university/'],['/school.html?slug=liberty-university','/schools/liberty-university/'],['/school.html?id=wgu','/schools/western-governors-university/'],['/school.html?school=not-a-college','/schools/']]){const legacy=await module.default.fetch(new Request('https://degreepath.test'+path,{redirect:'manual'}),{},{});assert.equal(legacy.status,301,'Legacy school views 301: '+path);assert.equal(legacy.headers.get('Location'),'https://degreepath.test'+location,'Legacy school view redirect: '+path);}
for(const path of ['/high-school','/high-school/']){const highSchool=await module.default.fetch(new Request('https://degreepath.test'+path),{},{});assert.equal(highSchool.status,301,path);assert.equal(highSchool.headers.get('Location'),'https://degreepath.test/high-school/dual-enrollment/',path);}
const unknownCurriculum=await module.default.fetch(new Request('https://degreepath.test/api/curriculum?program=unknown'),{},{});assert.equal(unknownCurriculum.status,404);
console.log(JSON.stringify({output,assets:Object.keys(assets).length,workerBytes:Buffer.byteLength(source),nativeWorkerBytes:Buffer.byteLength(nativeSource),ownerModuleBytes:Buffer.byteLength(businessESM),checks:'ESM, asset routes, API binding boundary passed'}));
