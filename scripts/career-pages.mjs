import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {brandTitle} from './seo-copy.mjs';
import {renderEditorialSection, renderPlanLinks} from './public-editorial.mjs';

const hubPath = '/careers/';
const pathwayHubPath = '/careers/professional-pathways/';
const hubCrumb = {name:'Careers by degree',path:hubPath};
const pathwayCrumb = {name:'Professional pathways',path:pathwayHubPath};
const reviewedOn = '2026-12-06';
const sportManagementId = 'sports-management';
const aiCareersId = 'ai-careers';
const reviewLabel = new Intl.DateTimeFormat('en-US', {dateStyle:'long',timeZone:'UTC'});
const projections = {
  title: 'BLS Table 1.2 · Occupational projections and characteristics',
  url: 'https://www.bls.gov/emp/tables/occupational-projections-and-characteristics.htm'
};
const fieldOfDegree = {
  title: 'BLS Field of Degree · Where people with different majors work',
  url: 'https://www.bls.gov/ooh/field-of-degree/home.htm'
};
const pathways = [
  ['architecture','Architect',[]],
  ['cpa','Certified public accountant',['accounting-finance']],
  ['social-work','Clinical social worker',['psychology']],
  ['law','Lawyer',['criminal-justice','humanities']],
  ['mental-health-counseling','Mental health counselor',['psychology']],
  ['occupational-therapy','Occupational therapist',['health']],
  ['physical-therapy','Physical therapist',['health']],
  ['physician-assistant','Physician assistant',['health']],
  ['nursing','Registered nurse',['health']],
  ['speech-language-pathology','Speech-language pathologist',['health','education']],
  ['teaching','Teacher',['education']]
];
// "Jobs for this degree" links on degree plan pages: the plan's field guides, AI or sports management guides when the
// plan title names them, then professional pathways that start from those fields. Every target is built below.
export function planCareerLinks({subjects = [], labels = {}, title = ''}) {
  const links = [];
  if (/\bAI\b|artificial intelligence/i.test(title)) links.push({href:hubPath + aiCareersId + '/', label:'AI careers'});
  if (/\bsports? management\b/i.test(title)) links.push({href:hubPath + sportManagementId + '/', label:'Sports management careers'});
  for (const id of subjects) if (labels[id]) links.push({href:hubPath + id + '/', label:labels[id] + ' careers'});
  for (const [id, label, fields] of pathways) if (fields.some(field => subjects.includes(field))) links.push({href:pathwayHubPath + id + '/', label:label + ' pathway'});
  return [...new Map(links.map(link => [link.href, link])).values()].slice(0, 6);
}
const dollars = new Intl.NumberFormat('en-US', {style:'currency',currency:'USD',maximumFractionDigits:0});
const count = new Intl.NumberFormat('en-US');
const signedPercent = new Intl.NumberFormat('en-US', {maximumFractionDigits:1,signDisplay:'exceptZero'});

async function loadGuide(id, label, {degreeFields} = {}) {
  assert.match(id, /^[a-z]+(?:-[a-z]+)*$/);
  const professional = Array.isArray(degreeFields);
  const input = (professional ? 'pathways/' : '') + id + '.json';
  const guide = JSON.parse(await readFile(new URL('../content/careers/' + input, import.meta.url), 'utf8'));
  const {title, seoTitle, description, lede, jobs, sections, sources} = guide;
  assert(title && seoTitle && description && lede, id + ' needs a title, description and introduction.');
  assert(sections.length >= 4 && sections.every(section => section.heading &&
    (section.paragraphs?.length || section.bullets?.length || section.table?.rows?.length)), id + ' needs substantive sections.');
  assert(sources.length >= 2 && sources.every(source => source.title && new URL(source.url).protocol === 'https:'), id + ' needs primary sources.');
  if (!professional) {
    assert(jobs.length >= 4 && new Set(jobs.map(job => job.soc)).size === jobs.length, id + ' needs distinct occupation records.');
    for (const {title, soc, pay, growth, openings, entry} of jobs) {
      assert(title && entry && /^\d{2}-\d{4}$/.test(soc) && Number.isInteger(pay) && pay > 0 &&
        Number.isFinite(growth) && Number.isInteger(openings) && openings >= 0, id + ' has invalid occupation data.');
    }
  }
  return {...guide, id, label, professional, degreeFields, path:(professional ? pathwayHubPath : hubPath) + id + '/'};
}

export async function buildCareerPages({origin, subjects, availableSubjects, hasSportManagementPlans, availablePlanPaths, esc, sourceLinks}) {
  const degreeTopics = {...subjects, [aiCareersId]:'AI careers', [sportManagementId]:'Sports management'};
  const [degreeGuides, pathwayGuides] = await Promise.all([
    Promise.all(Object.entries(degreeTopics).map(([id, label]) => loadGuide(id, label))),
    Promise.all(pathways.map(([id, label, degreeFields]) => loadGuide(id, label, {degreeFields})))
  ]);
  const card = guide => '<article class="resource-card"><h3><a href="' + guide.path + '">' +
    esc(guide.label) + '</a></h3><p>' + esc(guide.description) + '</p></article>';
  const collectionSchema = (title, path, guides) => [{
    '@context':'https://schema.org', '@type':'CollectionPage', name:title, url:origin + path,
    mainEntity:{
      '@type':'ItemList', itemListElement:guides.map((guide, index) => ({
        '@type':'ListItem', position:index + 1, name:guide.title, url:origin + guide.path
      }))
    }
  }];
  const aiGuide = degreeGuides.find(guide => guide.id === aiCareersId);
  const hubTitle = 'What can you do with your degree?';
  const hub = {
    path:hubPath, title:hubTitle, seoTitle:'Careers by Degree: Jobs and Salaries | DegreeSteps',
    description:'Explore jobs, U.S. median pay, job growth and study formats by degree field. Find education and licensing routes for individual professions.',
    date:aiGuide.reviewedOn || reviewedOn, crumbs:[hubCrumb],
    schema:collectionSchema(hubTitle, hubPath, [...degreeGuides, {title:'Professional pathways',path:pathwayHubPath}]),
    body:'<section class="site-container page-intro"><p class="page-context">Careers by degree</p><h1>' + esc(hubTitle) +
      '</h1><p class="page-lede">Compare jobs, pay and employment outlook across degree fields and specializations. See where online study can work and when you’ll need a lab, placement or supervised practice.</p>' +
      '<nav class="resource-subnav" aria-label="Explore careers"><a href="#degree-fields">Browse degree fields</a><a href="' +
      aiGuide.path + '">Explore AI careers</a><a href="' + pathwayHubPath + '">Explore professional pathways</a></nav></section>' +
      '<section class="site-container site-section" id="degree-fields"><div class="section-heading"><div><h2>Explore degree fields</h2></div></div>' +
      '<div class="resource-grid article-index">' + degreeGuides.map(card).join('') + '</div></section>' +
      '<div class="site-container narrow-content article-body"><section><h2>Planning for a specific profession?</h2>' +
      '<p>Start with the job you want. Each pathway guide shows the education, placements and licenses it takes, with school examples that may shorten part of the route.</p>' +
      '<p><a href="' + pathwayHubPath + '">Browse professional pathways</a></p></section>' +
      '<section><h2>How to compare the numbers</h2><p>The degree guides show national occupation medians from May 2025, projected employment change from 2025 to 2035, and projected annual openings. Openings include people leaving or changing occupations. Pay reflects workers across experience levels and varies by region and employer.</p>' +
      '<p>Check the degree, experience and licensing requirements for the job you want, then compare local job listings and program outcomes before enrolling.</p>' +
      sourceLinks([projections, fieldOfDegree]) + '</section></div>'
  };

  const pathwayTitle = 'Education pathways for licensed professions';
  const pathwayHub = {
    path:pathwayHubPath, title:pathwayTitle, seoTitle:'How to Enter a Licensed Profession | DegreeSteps',
    description:'Find the education and licensing route for your profession. Explore accelerated options, online prerequisites, and required hands-on training.',
    crumbs:[hubCrumb, pathwayCrumb],
    schema:collectionSchema(pathwayTitle, pathwayHubPath, pathwayGuides),
    body:'<section class="site-container page-intro"><h1>' + esc(pathwayTitle) +
      '</h1><p class="page-lede">Choose the profession you’re working toward. Each guide shows what you can study online, where a shorter route may fit, and what supervised training and licensing require.</p></section>' +
      '<section class="site-container site-section" aria-labelledby="pathway-list-title"><div class="section-heading"><div><h2 id="pathway-list-title">Find your profession</h2></div></div>' +
      '<div class="resource-grid article-index">' + pathwayGuides.map(card).join('') + '</div></section>' +
      '<div class="site-container narrow-content article-body"><section><h2>Compare the full timeline</h2>' +
      '<p>A combined degree, advanced standing or a year-round calendar may shorten school. Hybrid formats can make study easier to schedule. Count any unfinished prerequisites, application windows, placements, exams and supervised work before comparing total time.</p>' +
      '<p><a href="' + hubPath + '">Explore jobs you can pursue with different degrees</a></p></section></div>'
  };

  const articles = [...degreeGuides, ...pathwayGuides].map(guide => {
    const {professional} = guide;
    const sections = professional ? guide.sections : [careerOutlook(guide), ...guide.sections];
    const action = professional ? null : degreeAction(guide.id, availableSubjects, hasSportManagementPlans);
    const relatedTopic = {business:sportManagementId,[sportManagementId]:'business',[aiCareersId]:'technology'}[guide.id];
    const planLinks = renderPlanLinks((guide.planLinks || []).filter(link => availablePlanPaths.has(link.href)));
    const date = guide.reviewedOn || reviewedOn;
    const related = professional
      ? degreeGuides.filter(item => guide.degreeFields.includes(item.id))
      : [...degreeGuides.filter(item => item.id === relatedTopic),
        ...pathwayGuides.filter(item => item.degreeFields.includes(guide.id))];
    const topic = professional ? 'Professional pathways' : 'Careers by degree';
    const relatedHeading = professional ? 'Explore undergraduate fields'
      : relatedTopic ? 'Related career guides' : 'Professional pathways from this field';
    const indexPath = professional ? pathwayHubPath : hubPath;
    return {
      path:guide.path, date, title:guide.title, description:guide.description, kind:'article',
      seoTitle:brandTitle(guide.seoTitle),
      crumbs:[hubCrumb, ...(professional ? [pathwayCrumb] : []), {name:guide.label,path:guide.path}],
      schema:[{
        '@context':'https://schema.org', '@type':'Article', headline:guide.title, description:guide.description,
        mainEntityOfPage:origin + guide.path, image:origin + '/images/degreesteps-social.png',
        dateModified:date, author:{'@type':'Organization',name:'DegreeSteps',url:origin + '/about/'},
        publisher:{'@type':'Organization',name:'DegreeSteps',url:origin + '/'}, inLanguage:'en-US'
      }],
      body:'<article><header class="site-container article-header"><p class="page-context">' + topic + '</p><h1>' +
        esc(guide.title) + '</h1><p class="page-lede">' + esc(guide.lede) + '</p><div class="article-meta">' +
        '<span>DegreeSteps</span><span>Reviewed <time datetime="' + esc(date) + '">' +
        esc(reviewLabel.format(new Date(date + 'T00:00:00Z'))) + '</time></span></div>' +
        (guide.id === 'technology' ? '<p class="intro-note">Interested in working with AI? <a href="' +
          aiGuide.path + '">Explore AI careers</a> to compare roles and degree paths.</p>' : '') + '</header>' +
        '<div class="site-container article-layout">' + renderContents(sections, esc, Boolean(planLinks)) + '<div class="article-body">' +
        sections.map((section, index) => renderEditorialSection(section, index)).join('') +
        (planLinks ? '<section id="degree-plans"><h2>Compare reviewed degree plans</h2>' +
          '<p>Open a plan to see its courses, transfer options and study format.</p>' + planLinks + '</section>' : '') +
        // Sources stay complete but folded, like plan and school pages.
        (list => '<section id="sources" class="article-sources"><h2>Sources</h2><details class="article-sources-fold"><summary>Show all ' +
          (list.match(/<li>/g) || []).length + ' sources</summary>' + list + '</details></section>')(sourceLinks(professional ? guide.sources : [projections, ...guide.sources])) +
        (action ? '<section><h2>' + esc(action.heading) + '</h2><p>' + esc(action.text) +
          '</p><p><a class="site-button" href="' + esc(action.href) + '">' + esc(action.label) + '</a></p></section>' : '') +
        '</div></div></article>' +
        '<section class="site-container site-section">' +
        (related.length ? '<div class="section-heading"><div><h2>' + relatedHeading + '</h2></div></div><div class="resource-grid">' +
          related.map(card).join('') + '</div>' : '') +
        '<p><a class="text-link" href="' + indexPath + '">' +
        (professional ? 'Browse all professional pathways' : 'Browse all degree career guides') + '</a></p></section>'
    };
  });
  return [hub, pathwayHub, ...articles].map(page => ({date:reviewedOn, ...page, section:'resources'}));
}

function renderContents(sections, esc, hasPlanLinks) {
  return '<nav class="article-toc" aria-label="On this page"><h2>On this page</h2><ol>' +
    sections.map(({heading}, index) => '<li><a href="#section-' + (index + 1) + '">' + esc(heading) + '</a></li>').join('') +
    (hasPlanLinks ? '<li><a href="#degree-plans">Reviewed degree plans</a></li>' : '') +
    '<li><a href="#sources">Sources</a></li></ol></nav>';
}

function careerOutlook(guide) {
  return {
    heading:'Jobs, median pay and employment outlook',
    paragraphs:[guide.outlookIntro || 'These occupations show different ways to use this field of study, including roles that take further training. For context, the U.S. median across all occupations was $50,980 in May 2025 and BLS projects 3.5% employment growth across all occupations from 2025 to 2035.'],
    table:{
      caption:'U.S. occupation data from the Bureau of Labor Statistics',
      headers:['Occupation','Median annual pay','Projected growth','Annual openings','Typical way in'],
      responsive:'stacked',
      rows:guide.jobs.map(({title,pay,growth,openings,entry}) => [
        title, dollars.format(pay), signedPercent.format(growth) + '%', count.format(openings), entry
      ]),
      note:'Median pay covers workers across experience levels in May 2025. Growth and average annual openings are 2025–35 projections. Openings include replacement needs. Check typical entry requirements, local pay and opportunities separately.'
    }
  };
}

function degreeAction(id, availableSubjects, hasSportManagementPlans) {
  const sportManagement = id === sportManagementId;
  const subject = id === aiCareersId ? 'technology' : id;
  if (sportManagement ? hasSportManagementPlans : availableSubjects.has(subject)) {
    return {
      heading:'Compare degree plans in this field',
      text:'See the published coursework, transfer options and available study formats.',
      href:sportManagement ? '/programs.html?q=Sports+Management' : '/programs.html?subject=' + subject, label:'Browse matching degree plans'
    };
  }
  if (sportManagement) {
    return {
      heading:'Plan a sports management degree',
      text:'Use a college’s official program link to start a course plan for the degree you want.',
      href:'/request-plan.html', label:'Start with a sports management degree link'
    };
  }
  return {
    heading:'Have a degree program in mind?',
    text:'Confirm that the program meets the requirements for your target role. Use its catalog link to start planning your courses.',
    href:'/request-plan.html', label:'Start with a degree link'
  };
}
