# DegreeSteps voice audit, 2026-12-02

Companion to `docs/voice-guide.md`. Read-only audit of the live site (degreesteps.com). Nothing here changes behavior.

## How it was measured

- Crawled all 400 sitemap URLs plus 17 app screens (start, portal, programs, credits-worth, learn, compare-plans, guided, week, plan, courses, campuses, library, help, request-plan, school, import-courses, account), 417 pages in total, in headless Chrome at **390 x 844** (a phone), JavaScript on, images off, on 2026-12-02 between 9:35 and 10:10 AM ET.
- The plan screens (portal, plan, and the Walden and Liberty plan views) only show their real content after a student picks a plan. These were measured separately by opening a real plan (`/portal.html?usePlan=<plan id>`).
- **Words above the fold:** visible words in the first 844 px, excluding the site header and footer. **Total words:** visible words on the page; text inside closed "details" is counted separately as *collapsed*.
- **Actions above the fold:** visible links and buttons in the first 844 px, excluding the site header, footer and skip link. **Filled** means a solid-color button; more than one competes for the main action.
- **Internal terms:** matches for words a student would not use (evidence, ledger, recheck, cohort, provisional, residency, pathway, kit, scored, crosswalk, claim, hash, scope, accreditor, model, disclosed, confirm-with-school). Some are legitimate in context; the count shows how much page text depends on them.
- **Hedges:** may, might, generally, please note, simply, just, approximately, journey, subject to, "not yet confirmed", and similar.
- **Repeated boilerplate:** words in sentences of 8+ words that appear verbatim on 5 or more pages.
- **Heaviness score** (used only to rank): above-fold words / 40 (max 4) + total words / 500 (max 4) + 1.5 per extra filled button above the fold + 0.5 per tappable item beyond 3 (max 3) + internal terms / 8 (max 3) + hedges / 8 (max 2) + repeated words / 150 (max 3) + SEO flags (title over 60: 1, meta missing or over 155: 1, duplicate title: 1, no H1: 2). Higher is worse. Medians are used when a template has many pages.

## Sitewide findings

- **361 of 417 pages have a title over 60 characters; 345 have a meta description over 155** (7 have none). Transfer course pages (215 of them) average 79-character titles and 234-character descriptions.
- **8 sentences repeat word-for-word on all 215 transfer course pages** ("Each school evaluates your official transcript, completion dates and eligibility before it gives credit." and 7 more); 17 repeat word-for-word on all 59 plan pages.
- **Seven of the top 10 screens show no solid primary button above the fold** (rankings, compare, blog, guides, finder, transfer directory). They open with explanation, not an action. The My plan screens show two filled buttons plus 13 to 14 other tappable items.
- **Slogan H1s instead of search phrases** on the rankings (3 pages), compare, finder, start and home pages. Blog, guides and plan pages already use real phrases.
- Only one duplicate title pair: `portal.html` and `plan.html` (both "DegreeSteps — My degree plan"); both are app screens.
- Mobile overflow: none found on any of the 417 pages.
- One wording to review: the plan screen shows **"Already accepted: 0"**. The count is correct (courses with confirmed acceptance), but the label sits next to future courses and reads as if acceptance were expected. Suggested: "Confirmed by the school".

## Worst 10 screens (390px)

Screenshots are in `/workspace/ds-voice/shots/audit/` as `<name>-390-before-top.png` (first screen) and `<name>-390-before-full.png` (first 5,000 px).

| # | Screen | URL | Pages | Score | Words above fold | Total words (collapsed) | Actions above fold (filled) | Internal terms | Hedges | Repeated words | Title >60 / Meta >155 | What is wrong | Screenshot |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | College rankings (general) | /rankings/ | 1 | 11.5 | 69 | 1866 (9125) | 1 (0) | 67 | 55 | 0 | 1 of 1 / 0 of 1 | The intro, a "See the evidence behind each score" card and 54 links all sit before a student sees a college. 67 internal terms (evidence, recheck, cohort, provisional) and 55 hedges. H1 is a slogan, not a search phrase; title is 72 characters. | 01-rankings |
| 2 | Degree plan pages (59) | /degree-plans/* | 59 | 10.8 | 60 | 1354 (1218) | 2 (1) | 11 | 4 | 1052 | 38 of 59 / 59 of 59 | Same 17 sentences on all 59 pages (about 1,050 repeated words each). 98 links per page. Title over 60 on 38 of 59; meta over 155 on 59 of 59. "Evidence" and "ledger" as visible terms. | 02-plan-page-wgu-cyber |
| 3 | Rankings: campus and military | /rankings/campus/, /rankings/military/ | 2 | 10.8 | 72 | 1774 (4856) | 1 (0) | 72 | 28 | 0 | 1 of 2 / 0 of 2 | Same pattern as #1 (72 internal terms, 54 links, 4,900 collapsed words). H1 is a slogan ("Keep the campus. Explore your head start."). | 03-rankings-military |
| 4 | My plan (app) with school confirmation | /portal.html?usePlan=… (plan.html) | 2 sampled | 10.1 (Liberty CJ) / 9.0 (Walden MBA) | 89 / 98 | 566 (1055) / 1020 (3190) | 14 (2) / 13 (2) | 4 | 5 | 0 | app screen, not indexed | 14 to 15 tappable items and 2 filled buttons above the fold on a phone; the school-confirmation box repeats its own explanation, adds a second email button and a hint. Walden notice: 150+ words, two full quotes, no clear action. | 04-my-plan-liberty-cj, 12-my-plan-walden-mba |
| 5 | Compare costs | /compare/ | 1 | 9.4 | 93 | 2052 (245) | 1 (0) | 15 | 2 | 0 | 1 of 1 / 0 of 1 | 2,050 visible words. A paragraph of caveats ("These are generic tuition illustrations, not DegreeSteps plans...") sits above the first number. H1 is a slogan. | 05-compare |
| 6 | My courses (app) | /courses.html | 1 | 9.2 | 61 | 316 (5047) | 11 (1) | 33 | 0 | 0 | 0 of 1 / 1 of 1 | 11 tappable items above the fold, 33 internal terms (sourced, evidence), no meta description. | 06-courses-app |
| 7 | Blog posts (19) | /blog/* | 19 | 8.4 | 79 | 1294 (0) | 1 (0) | 4 | 3 | 144 | 19 of 19 / 13 of 19 | All 19 titles over 60 characters (avg 82); 13 of 19 metas over 155. Same 144-word block repeated. H1s are good questions. | 07-blog-old-credits |
| 8 | Student guides (11) | /guides/* | 11 | 8.0 | 84 | 1200 (0) | 1 (0) | 5 | 5 | 148 | 11 of 11 / 6 of 11 | All 11 titles over 60; 6 of 11 metas over 155; 150 repeated words per page; 5 hedges. | 08-guide-campus |
| 9 | Degree finder | /programs.html | 1 | 7.8 | 47 | 1792 (76) | 13 (0) | 0 | 0 | 0 | 0 of 1 / 0 of 1 | 13 tappable items above the fold; generic H1 ("Find your degree."), generic title ("Available degree plans — DegreeSteps"). | 09-finder |
| 10 | Transfer course directory | /transfer/ | 1 | 7.5 | 57 | 2741 (0) | 0 (0) | 0 | 0 | 8 | 1 of 1 / 1 of 1 | 217 links and 2,741 visible words; title 71 characters; meta over 155. | 10-transfer-index |

Highest reach just outside the top 10: **transfer course pages** (215 pages, score 6.7: 213 titles over 60, all 215 descriptions over 155, 270 repeated words each) and **doctorate pages** (22 pages, score 7.0: titles 81 to 130 characters (avg 109), descriptions averaging 263). Fixing the transfer-page template alone corrects 215 pages.

## Does each template target a real search phrase?

| Template | H1 today | Verdict | Target phrase |
|---|---|---|---|
| Home | Your degree. Within reach. | Slogan | "plan a degree with transfer credit" (title is fine) |
| Finder | Find your degree. | Generic | "degree plans that accept transfer credit" |
| School pages (11) | East Texas A&M University | Name only | "[school] transfer credit policy" |
| Plan pages (59) | WGU Communications – B.S. transfer plan | **Yes**; title and meta too long | "[school] [degree] transfer credit" |
| Transfer course pages (215) | Where ASU Universal Learner Computer Applications and Information Technology counts toward a degree | Yes, but 100+ characters | "does [course] transfer to [school]" |
| Rankings (3) | Find a transfer-friendly college. / Keep the campus. Explore your head start. | Slogans | "colleges that accept transfer credit" |
| Compare | See what transfer could change. | Slogan | "compare college costs with transfer credit" |
| Methodology | How the college ratings work. | Fine for the intent | keep |
| Research / blog / guides | The question the page answers | **Yes**; titles over 60 | keep the H1, shorten the title |
| Doctorates | Doctor of Nursing Practice (Post-Master's) | Name only | "[school] [doctorate] cost and time" |
| Start, Portal, Learn, Course Help, My courses | app screens | Not indexed; fix titles only where several share one | n/a |

## All templates (median per page, 390px)

| Template | Pages | Words above fold | Total words | Collapsed words | Actions above fold | Filled | Internal terms | Hedges | Repeated words | Title >60 | Meta >155 or none | No H1 | No structured data |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| account | 1 | 60 | 60 | 0 | 10 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| authors | 1 | 72 | 137 | 0 | 0 | 0 | 4 | 0 | 58 | 1 | 1 | 0 | 0 |
| authors-index | 1 | 42 | 107 | 0 | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| blog | 19 | 79 | 1294 | 0 | 1 | 0 | 4 | 3 | 144 | 19 | 13 | 0 | 0 |
| blog-index | 1 | 26 | 848 | 0 | 0 | 0 | 3 | 0 | 71 | 0 | 0 | 0 | 0 |
| campuses-app | 1 | 58 | 404 | 21 | 4 | 0 | 1 | 1 | 8 | 0 | 1 | 0 | 1 |
| compare-index | 1 | 93 | 2052 | 245 | 1 | 0 | 15 | 2 | 0 | 1 | 0 | 0 | 0 |
| compare-plans | 1 | 69 | 86 | 106 | 3 | 0 | 1 | 0 | 0 | 0 | 1 | 0 | 1 |
| courses-app | 1 | 61 | 316 | 5047 | 11 | 1 | 33 | 0 | 0 | 0 | 1 | 0 | 1 |
| credit-source | 32 | 60 | 158 | 86 | 1 | 1 | 0 | 0 | 60 | 31 | 16 | 0 | 0 |
| credit-source-index | 1 | 63 | 1166 | 0 | 0 | 0 | 1 | 4 | 13 | 1 | 0 | 0 | 0 |
| credits-worth | 1 | 106 | 215 | 155 | 5 | 1 | 1 | 0 | 0 | 0 | 1 | 0 | 1 |
| doctorate | 22 | 78 | 679 | 434 | 2 | 1 | 6 | 2 | 52 | 22 | 22 | 0 | 0 |
| doctorate-index | 1 | 57 | 1155 | 0 | 2 | 1 | 2 | 1 | 0 | 1 | 0 | 0 | 0 |
| finder | 1 | 47 | 1792 | 76 | 13 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| guide | 11 | 84 | 1200 | 0 | 1 | 0 | 5 | 5 | 148 | 11 | 6 | 0 | 0 |
| guide-index | 1 | 64 | 453 | 0 | 1 | 0 | 3 | 0 | 172 | 0 | 0 | 0 | 0 |
| guided | 1 | 46 | 46 | 0 | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| help | 1 | 68 | 68 | 62 | 6 | 1 | 0 | 0 | 0 | 0 | 1 | 0 | 1 |
| home | 1 | 74 | 499 | 887 | 3 | 1 | 4 | 1 | 69 | 0 | 0 | 0 | 0 |
| import | 1 | 84 | 139 | 363 | 3 | 0 | 4 | 0 | 0 | 0 | 1 | 0 | 1 |
| info-about | 1 | 89 | 417 | 0 | 0 | 0 | 1 | 4 | 0 | 0 | 0 | 0 | 0 |
| info-faq | 1 | 54 | 123 | 349 | 0 | 0 | 3 | 3 | 13 | 1 | 0 | 0 | 0 |
| info-how-it-works | 1 | 83 | 293 | 46 | 3 | 1 | 0 | 0 | 13 | 0 | 0 | 0 | 0 |
| info-integrity | 1 | 75 | 275 | 0 | 0 | 0 | 1 | 2 | 0 | 0 | 0 | 0 | 0 |
| info-privacy | 1 | 91 | 1539 | 0 | 0 | 0 | 3 | 6 | 0 | 0 | 0 | 0 | 0 |
| info-resources | 1 | 53 | 572 | 0 | 1 | 0 | 3 | 1 | 186 | 1 | 0 | 0 | 0 |
| info-terms | 1 | 74 | 398 | 0 | 0 | 0 | 3 | 4 | 0 | 0 | 0 | 0 | 0 |
| info-why-its-free | 1 | 79 | 152 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 0 | 0 | 0 |
| learn | 1 | 90 | 105 | 0 | 4 | 1 | 0 | 0 | 0 | 0 | 1 | 0 | 1 |
| library | 1 | 49 | 633 | 0 | 2 | 0 | 3 | 5 | 0 | 0 | 0 | 0 | 1 |
| methodology | 2 | 74 | 1594 | 363 | 0 | 0 | 148 | 3 | 0 | 0 | 0 | 0 | 0 |
| plan-app | 1 | 48 | 48 | 13 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| plan-page | 59 | 60 | 1354 | 1218 | 2 | 1 | 11 | 4 | 1052 | 38 | 59 | 0 | 0 |
| plan-page-index | 1 | 80 | 664 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 |
| portal | 1 | 48 | 48 | 13 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| rankings | 2 | 72 | 1774 | 4856 | 1 | 0 | 72 | 28 | 0 | 1 | 0 | 0 | 0 |
| rankings-index | 1 | 69 | 1866 | 9125 | 1 | 0 | 67 | 55 | 0 | 1 | 0 | 0 | 0 |
| request-plan | 1 | 74 | 74 | 25 | 6 | 1 | 0 | 0 | 0 | 0 | 1 | 0 | 1 |
| research | 5 | 56 | 977 | 647 | 1 | 0 | 3 | 5 | 35 | 5 | 3 | 0 | 0 |
| research-index | 1 | 72 | 231 | 0 | 2 | 0 | 0 | 0 | 0 | 1 | 1 | 0 | 0 |
| school-app | 1 | 85 | 619 | 0 | 5 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| school-page | 11 | 51 | 66 | 357 | 1 | 1 | 2 | 0 | 52 | 11 | 5 | 0 | 0 |
| school-page-index | 1 | 58 | 347 | 0 | 2 | 0 | 0 | 0 | 13 | 1 | 0 | 0 | 0 |
| school-transfer | 215 | 65 | 520 | 0 | 2 | 0 | 1 | 1 | 270 | 213 | 215 | 0 | 0 |
| school-transfer-index | 1 | 57 | 2741 | 0 | 0 | 0 | 0 | 0 | 8 | 1 | 1 | 0 | 0 |
| start | 1 | 60 | 665 | 732 | 2 | 0 | 12 | 0 | 192 | 0 | 0 | 0 | 1 |
| start-plan-step | 1 | 97 | 97 | 0 | 6 | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 1 |
| week | 1 | 38 | 38 | 0 | 3 | 1 | 0 | 0 | 0 | 0 | 1 | 0 | 1 |

Structured data: "No structured data" is expected for app screens. No page has invalid JSON-LD.

## Proposed rollout (PR batches)

Each batch is its own PR, small enough to review on a phone, with before and after screenshots at 390 and 1280. Merge and deploy stay with Jeremy.

1. **Voice guide and school-confirmation notice** (this draft PR, once approved). Walden notice becomes the shared notice for every plan that needs school confirmation.
2. **Search copy sweep, no layout change:** titles at 60 characters or fewer and descriptions at 155 or fewer for transfer course pages (215), plan pages (59), doctorates (22), blog (19), guides (11), credit sources (32). Highest SEO gain, lowest risk. Add a build test that fails on a long title or description.
3. **Plan pages:** hero (done in this draft), then fold the repeated disclaimers into one "About this plan" disclosure and put the estimate range under the main button.
4. **Rankings (3 pages):** short hero, one primary action (find a college), the rating explanation behind one link, student words instead of internal terms.
5. **My plan screen:** one primary action per step (the step model in the voice guide), fewer tappable items above the fold, rename "Already accepted".
6. **Compare, finder, home, start:** search-phrase H1s, one primary action each.
7. **Transfer course and school pages:** replace the 8 repeated sentences with one collapsed "How this page works" link.
8. **Research, guides, blog, methodology:** keep content, shorten titles and intros, move internal terms into collapsed method notes.
9. **Course Help (Learn):** apply the guide to each new step as it is built.

