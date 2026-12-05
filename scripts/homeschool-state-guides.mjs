/** State-specific application, transcript, and transfer guidance for homeschool families. */
import {homeschoolPath} from './homeschool-guide.mjs';
import {homeschoolChecklistPrograms} from './homeschool-state-options.mjs';

const escape = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

function sourceLinks(sources) {
  return sources.map(({label, url}) => {
    const source = new URL(url);
    if (source.protocol !== 'https:' || source.username || source.password) {
      throw Error('State guide sources require public HTTPS links.');
    }
    return `<a href="${escape(source.href)}">${escape(label)}</a>`;
  }).join(' · ');
}

function articleParagraphs(section) {
  return section.paragraphs.map(text => `<p>${escape(text)}</p>`).join('\n');
}

export function renderHomeschoolStateGuide(guide) {
  const reviewDate = new Intl.DateTimeFormat('en-US', {dateStyle: 'long', timeZone: 'UTC'}).format(new Date(guide.reviewedOn));
  const worksheetPath = homeschoolPath + 'transcript-worksheet/';
  const slug = guide.path.slice(homeschoolPath.length, -1);
  const program = homeschoolChecklistPrograms[slug];
  const checklist = program
    ? `<a class="text-link" href="${homeschoolPath}application-checklist/#${slug}">Check ${program} dates and forms</a>` : '';
  const steps = guide.steps.map(step => `
    <li>
      <h3>${escape(step.heading)}</h3>
      <p>${escape(step.text)}</p>
      <div class="hs-guide-source">${sourceLinks(step.sources)}</div>
    </li>`).join('');
  const sections = guide.sections.map((section, index) => `
<section class="site-container hs-section" aria-labelledby="state-topic-${index + 1}">
  <div class="article-body">
    <h2 id="state-topic-${index + 1}">${escape(section.heading)}</h2>
    ${articleParagraphs(section)}
    <p class="hs-guide-source">${sourceLinks(section.sources)}</p>
  </div>
</section>`).join('');

  return `
<section class="site-container page-intro hs-hero">
  <h1>${escape(guide.title)}</h1>
  <p class="page-lede">${escape(guide.lede)}</p>
  <div class="hs-actions"><a class="site-button" href="#state-application">Get application steps</a>${checklist}<a class="text-link" href="${worksheetPath}">Open the course checklist</a></div>
</section>

<section class="site-container hs-section" aria-labelledby="state-application">
  <h2 id="state-application">How to apply</h2>
  <ol class="hs-steps">${steps}
  </ol>
</section>
${sections}

<section class="site-container hs-section" aria-labelledby="state-example">
  <h2 id="state-example">${escape(guide.example.heading)}</h2>
  <div class="hs-example">
    <div class="article-body hs-example-head">
      ${articleParagraphs(guide.example)}
      <p class="hs-guide-source">${sourceLinks(guide.example.sources)}</p>
    </div>
  </div>
  <p><a class="text-link" href="${homeschoolPath}course-examples/">See more worked course examples</a></p>
  <p class="hs-guide-source">Sources checked <time datetime="${escape(guide.reviewedOn)}">${escape(reviewDate)}</time>.</p>
</section>

<section class="site-container final-cta">
  <div><h2>Choose a course you can use.</h2><p>Explore your target degree and confirm where the course fits before you register.</p></div>
  <div><a class="site-button" href="/start.html?from=homeschool">Build my high school plan</a><p><a href="${homeschoolPath}">Back to the homeschool dual enrollment guide</a></p></div>
</section>`;
}
