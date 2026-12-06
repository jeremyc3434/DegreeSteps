import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {brandTitle} from './seo-copy.mjs';
import {renderEditorialSection} from './public-editorial.mjs';

const hubPath = '/careers/';
const professionalId = 'professional-pathways';
const pathFor = id => hubPath + id + '/';
const reviewedOn = '2026-12-06';
const projections = {
  title: 'BLS Table 1.2 · Occupational projections and characteristics',
  url: 'https://www.bls.gov/emp/tables/occupational-projections-and-characteristics.htm'
};
const fieldOfDegree = {
  title: 'BLS Field of Degree · Where people with different majors work',
  url: 'https://www.bls.gov/ooh/field-of-degree/home.htm'
};
const dollars = new Intl.NumberFormat('en-US', {style:'currency',currency:'USD',maximumFractionDigits:0});
const count = new Intl.NumberFormat('en-US');
const signedPercent = new Intl.NumberFormat('en-US', {maximumFractionDigits:1,signDisplay:'exceptZero'});

export async function buildCareerPages({origin, subjects, availableSubjects, esc, sourceLinks}) {
  const definitions = [...Object.entries(subjects), [professionalId, 'Law, nursing & teaching']];
  const relatedIds = {
    business:['accounting-finance','technology'],
    'accounting-finance':['business','technology'],
    technology:['business','accounting-finance'],
    health:[professionalId,'psychology'],
    psychology:['health','education'],
    'criminal-justice':[professionalId,'psychology'],
    education:[professionalId,'humanities'],
    humanities:['education','business'],
    faith:['psychology','humanities'],
    [professionalId]:['criminal-justice','health','education']
  };
  const guides = await Promise.all(definitions.map(async ([id, label]) => {
    assert.match(id, /^[a-z]+(?:-[a-z]+)*$/);
    const guide = JSON.parse(await readFile(new URL('../content/careers/' + id + '.json', import.meta.url), 'utf8'));
    const {title, seoTitle, description, lede, jobs, sections, sources} = guide;
    assert(title && seoTitle && description && lede, id + ' needs a title, description and introduction.');
    assert(sections.length >= 4 && sections.every(section => section.heading &&
      (section.paragraphs?.length || section.bullets?.length || section.table?.rows?.length)), id + ' needs substantive sections.');
    assert(sources.length >= 2 && sources.every(source => source.title && new URL(source.url).protocol === 'https:'), id + ' needs primary sources.');
    if (id !== professionalId) {
      assert(jobs.length >= 4 && new Set(jobs.map(job => job.soc)).size === jobs.length, id + ' needs distinct occupation records.');
      for (const {title, soc, pay, growth, openings, entry} of jobs) {
        assert(title && entry && /^\d{2}-\d{4}$/.test(soc) && Number.isInteger(pay) && pay > 0 &&
          Number.isFinite(growth) && Number.isInteger(openings) && openings >= 0, id + ' has invalid occupation data.');
      }
    }
    return {...guide, id, label, path:pathFor(id)};
  }));

  const hubCrumb = {name:'Careers by degree',path:hubPath};
  const professional = guides.at(-1);
  const subjectsOnly = guides.slice(0, -1);
  const hubTitle = 'What can you do with your degree?';
  const hubDescription = 'Explore jobs, U.S. median pay, job growth and study formats by degree field. See accelerated routes into law, nursing and teaching.';
  const card = guide => '<article class="resource-card"><h3><a href="' + guide.path + '">' +
    esc(guide.label) + '</a></h3><p>' + esc(guide.description) + '</p></article>';
  const sectionLinks = sections => (
    '<nav class="article-toc" aria-label="On this page"><h2>On this page</h2><ol>' +
    sections.map(({heading}, index) => '<li><a href="#section-' + (index + 1) + '">' + esc(heading) + '</a></li>').join('') +
    '<li><a href="#sources">Sources</a></li></ol></nav>'
  );
  const hub = {
    path:hubPath, title:hubTitle, seoTitle:'Careers by Degree: Jobs and Salaries | DegreeSteps',
    description:hubDescription, crumbs:[hubCrumb],
    schema:[{
      '@context':'https://schema.org', '@type':'CollectionPage', name:hubTitle, url:origin + hubPath,
      mainEntity:{
        '@type':'ItemList', itemListElement:guides.map((guide, index) => ({
          '@type':'ListItem', position:index + 1, name:guide.title, url:origin + guide.path
        }))
      }
    }],
    body:'<section class="site-container page-intro"><p class="page-context">Careers by degree</p><h1>' + esc(hubTitle) +
      '</h1><p class="page-lede">Compare jobs, pay and employment outlook across nine degree fields. See where online study can work and when you’ll need a lab, placement or supervised practice.</p>' +
      '<nav class="resource-subnav" aria-label="Explore careers"><a href="#degree-fields">Browse degree fields</a><a href="' +
      professional.path + '">Explore law, nursing and teaching routes</a></nav></section>' +
      '<section class="site-container site-section" id="degree-fields"><div class="section-heading"><div><h2>Explore degree fields</h2></div></div>' +
      '<div class="resource-grid article-index">' + subjectsOnly.map(card).join('') + '</div></section>' +
      '<div class="site-container narrow-content article-body"><section><h2>Start online, then pursue a licensed career</h2><p>' +
      esc(professional.description) + '</p><p><a href="' + professional.path + '">' + esc(professional.title) + '</a></p></section>' +
      '<section><h2>How to compare the numbers</h2><p>Each guide shows national occupation medians from May 2025, projected employment change from 2025 to 2035, and projected annual openings. Openings include people leaving or changing occupations. Pay reflects workers across experience levels and varies by region and employer.</p>' +
      '<p>Use the job examples to compare options. Check the degree, experience and licensing requirements for the job you want, then compare local job listings and program outcomes before enrolling.</p>' +
      sourceLinks([projections, fieldOfDegree]) + '</section></div>'
  };

  const articles = guides.map(guide => {
    const isProfessional = guide.id === professionalId;
    const sections = isProfessional ? guide.sections : [careerOutlook(guide), ...guide.sections];
    const action = nextStep(guide.id, availableSubjects);
    const related = (relatedIds[guide.id] || []).map(id => guides.find(item => item.id === id)).filter(Boolean);
    return {
      path:guide.path, title:guide.title, description:guide.description, kind:'article',
      seoTitle:brandTitle(guide.seoTitle),
      crumbs:[hubCrumb, {name:guide.label,path:guide.path}],
      schema:[{
        '@context':'https://schema.org', '@type':'Article', headline:guide.title, description:guide.description,
        mainEntityOfPage:origin + guide.path, image:origin + '/images/degreesteps-social.png',
        dateModified:reviewedOn, author:{'@type':'Organization',name:'DegreeSteps',url:origin + '/about/'},
        publisher:{'@type':'Organization',name:'DegreeSteps',url:origin + '/'}, inLanguage:'en-US'
      }],
      body:'<article><header class="site-container article-header"><p class="page-context">Careers by degree</p><h1>' +
        esc(guide.title) + '</h1><p class="page-lede">' + esc(guide.lede) + '</p><div class="article-meta">' +
        '<span>DegreeSteps</span><span>Reviewed <time datetime="' + reviewedOn + '">December 6, 2026</time></span></div></header>' +
        '<div class="site-container article-layout">' + sectionLinks(sections) + '<div class="article-body">' +
        sections.map((section, index) => renderEditorialSection(section, index)).join('') +
        '<section id="sources" class="article-sources"><h2>Sources</h2>' +
        sourceLinks(isProfessional ? guide.sources : [projections, ...guide.sources]) + '</section>' +
        '<section><h2>' + esc(action.heading) + '</h2><p>' + esc(action.text) + '</p><p><a class="site-button" href="' +
        esc(action.href) + '">' + esc(action.label) + '</a></p></section></div></div></article>' +
        '<section class="site-container site-section"><div class="section-heading"><div><h2>Keep exploring</h2></div>' +
        '<a class="text-link" href="' + hubPath + '">All career guides</a></div><div class="resource-grid">' +
        related.map(card).join('') + '</div></section>'
    };
  });
  return [hub, ...articles].map(page => ({...page, date:reviewedOn, section:'resources'}));
}

function careerOutlook(guide) {
  return {
    heading:'Jobs, median pay and employment outlook',
    paragraphs:['These occupations show different ways to use this field of study, including roles that take further training. For context, the U.S. median across all occupations was $50,980 in May 2025 and BLS projects 3.5% employment growth across all occupations from 2025 to 2035.'],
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

function nextStep(id, availableSubjects) {
  if (id === professionalId) {
    return {
      heading:'Choose your undergraduate starting point',
      text:'Compare majors that help you meet prerequisites and give you other career options along the way.',
      href:hubPath, label:'Compare careers by degree'
    };
  }
  if (availableSubjects.has(id)) {
    return {
      heading:'Compare degree plans in this field',
      text:'See the published coursework, transfer options and available study formats.',
      href:'/programs.html?subject=' + id, label:'Browse matching degree plans'
    };
  }
  return {
    heading:'Have a degree program in mind?',
    text:'Confirm that the program meets the requirements for your target role. Use its catalog link to start planning your courses.',
    href:'/request-plan.html', label:'Start with a degree link'
  };
}
