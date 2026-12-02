# DegreeSteps voice guide (draft for review)

Status: draft, 2026-12-02. Nothing here ships sitewide until Jeremy approves it. The audit behind it is in `docs/voice-audit-2026-12-02.md`.

## Who we write for

Working adults who want a degree and are short on time and money. They read on a phone, between tasks. They are not researchers. They came to find out three things: **Will my credits count? What will it cost? How fast can I finish?**

Every screen answers one of those, then tells them the next thing to do.

## Tone

- **Professional and direct.** Like a good academic advisor: calm, specific, never salesy.
- **Second person.** "Add your courses", not "Students may add courses".
- **Plain words.** Say what a thing is in the words a student would use. No internal terms.
- **Honest about limits, in one line.** Say what is unknown and who can settle it. Do not apologize or hedge three times.

## Rules for every screen

1. **Lead with the action.** The first thing a student sees is what to do next. One primary button per screen.
2. **One sentence of why.** After the action, one short sentence says why it matters. No second explanation.
3. **Max about two short lines before an action.** If a student must scroll past a paragraph to find the button, cut the paragraph.
4. **Details are collapsed, not deleted.** Quotes, sources, long policies and methods sit behind a clearly labelled "See …" disclosure. They stay one tap away and stay exact.
5. **Numbers over adjectives.** "Saves about $4,200" beats "significant savings". Show the range and label it an estimate.
6. **No filler.** Cut "please note", "it is important to", "simply", "in order to", "we recommend that you", "may", "might", "generally" unless the uncertainty is real and specific. If it is real, say who decides ("Walden decides").
7. **Say each caveat once.** One short estimate line per screen. Do not repeat the same disclaimer in every section or on every page; link to the full note.
8. **Name the next step, not the process.** "Ask Walden which rule applies" not "Confirm the applicability of the transfer provision".
9. **Buttons are verbs.** "Copy my question", "See my plan", "Add my courses". Never "Submit", "Click here" or "Learn more".
10. **Headings are answers or actions**, not labels. "You could save $4,200" beats "Cost summary".

## Words to use and words to retire

| Say | Not |
| --- | --- |
| Ask the school first | Confirmation tier, confirm-with-school status |
| Not yet confirmed by the school | Unresolved, provisional (when it means "unconfirmed") |
| Rules we checked / Where this comes from | Evidence, ledger, receipts, provenance |
| Checked on Dec 1, 2026 | Recheck-by date, catalog edition hash |
| Courses that fit this degree | Kit, pathway, crosswalk |
| How we rate colleges | Scoring methodology, unscored |
| Credits you must take at the school | Residency |
| Estimate | Projection, planning-grade figure |
| Starts before / after May 2024 | Cohort |

Keep exact terms where precision matters and put them in the collapsed detail (for example the accreditor's name, a catalog quote, or a unit).

## Non-negotiables (from the audit rules; copy changes never loosen these)

- **Never call a future course "Accepted".** Course progress, transfer evidence and school acceptance stay separate. Use "Listed by the school", "Proposed", "Needs school confirmation".
- **Real units.** Say "25 quarter credits" or "15 semester credits". Never convert silently or drop the unit.
- **Cost and pace are estimates.** Label every cost and time figure "estimate" once, near the number.
- **Sources and quotes stay available.** Collapsed, never deleted. Every quote is exact.
- **No invented badges.** Only labels the data supports.
- **School-confirmation needs stay visible.** A plan that needs school confirmation says so above the fold, in one line, with one action.
- **Only regionally accredited programs are shown.** Ownership, legal and sentiment signals stay on cards and filters, never in ratings or order.
- **Share links stay sanitized.**

## Search rules (SEO)

1. **H1 uses the phrase a student would type.** Pattern: `[School] [degree] transfer credit and cost`, `How many credits transfer to [School]?`, `[Course] transfer credit at [School]`. One H1 per page.
2. **Title: unique, 60 characters or fewer.** Lead with the phrase, then ` | DegreeSteps`. Budget: about 45 characters for the phrase.
3. **Meta description: 155 characters or fewer.** Say what the page answers and one concrete fact. No "Explore…" openers.
4. **Descriptive link text.** "See Walden's MBA plan", not "Learn more" or "Open a plan".
5. **Honest structured data.** Only markup the page truly shows (Breadcrumb, Article, Course, ItemList where the list is visible). No review, rating or price markup we cannot support.
6. **Do not repeat boilerplate paragraphs across pages.** Repeated blocks go in one collapsed "How this page works" link.
7. **Real search intent per template.** Each template has one target query shape (see the table below). Do not target a phrase the page does not answer.

| Template | Target query | Example H1 |
| --- | --- | --- |
| Plan page | `[school] [degree] transfer credit` | WGU B.S. Communications: transfer plan, cost and time |
| School | `[school] transfer credit policy` | How many credits transfer to Purdue Global |
| Transfer course | `[course] transfer credit [school]` | Does Sophia English Composition I transfer? |
| Rankings | `best colleges that accept transfer credit` | Colleges that take the most transfer credit |
| Guide / blog | the question the page answers | Do old college credits still count? |

## The degree journey (one action per step)

Every screen belongs to one step. The page tells the student which step they are on and offers one action to finish it.

| # | Step | Student question | The one action | Where it lives |
| --- | --- | --- | --- | --- |
| 1 | Find a program | What should I study, and where? | Pick a degree | Home, Finder, Rankings |
| 2 | Check transfer credit | Which of my credits count? | Add my courses | Credits worth, My plan |
| 3 | Estimate cost and time | What will it cost, how fast? | See my estimate | My plan |
| 4 | Confirm with the school | Will the school accept it? | Copy my question / Email the school | My plan notice |
| 5 | Enroll | How do I start? | Go to the school's application | Plan, school page |
| 6 | Plan courses | What do I take this term? | Start this week's course | This week |
| 7 | Finish | What is left? | Mark a course done | My plan, Course workspace |

Rules for steps:

- Show the step name in one small label ("Step 4 of 7: Confirm with the school"). Never more than one primary button per step.
- A step that is blocked says what unblocks it, in one line ("Ask Walden which transfer rule applies").
- Do not show steps 5 to 7 as available until the student has done 4 for a plan that needs school confirmation.

## Page recipe

```
Step label (small)
H1: the student's phrase or the answer
One line: why it matters (<= 20 words)
[ One primary button ]
Key numbers (2 to 4, each labeled estimate where it is one)
> See details   (sources, quotes, method, long caveats)
```

## Example: a school-confirmation notice

Before (about 150 words, no clear action):

> **Before you pay for courses, ask the school:** Which transfer rule applies to you? Walden's student handbook gives two for this program, and Walden's catalog doesn't say which one applies to Tempo Learning students. Confirm with Walden before counting any transfer credit; this estimate assumes no transfer. Handbook rule, May 2024 or later (25 quarter credits): "…" Handbook rule, Before May 2024 (15 semester credits): "…" This course plan is complete, but these points are not yet confirmed in the school's published rules. [Email the school these questions] [Copy the email]

After (about 25 words visible, one action, everything else one tap away):

> **Confirm with the school first**
> Walden University lists two transfer rules for this program. Ask which one applies to you before you count transfer credit.
> **[Copy my question]** Paste it into Walden University's contact form.
> ▸ See Walden's handbook rules

## Checklist before shipping any copy change

- [ ] One primary action above the fold on a phone (390px).
- [ ] No more than about two short lines before it.
- [ ] No term from the "retire" list outside a collapsed detail.
- [ ] Every number labeled estimate where it is one; units written out.
- [ ] No future course called "Accepted".
- [ ] Sources and exact quotes still reachable.
- [ ] H1 has the search phrase; title <= 60; meta <= 155; link text descriptive.
- [ ] Same caveat not repeated on the page.

## Search titles and descriptions

- Title: 60 characters or fewer including the brand. Lead with what the student searches for. `scripts/seo-copy.mjs` adds " | DegreeSteps" only when it fits.
- Description: 50–155 characters. Say what the page helps them do, then the one fact that matters. No trailing hedges.
- Hand-written pages (guides, articles, research, hubs): set `title` and `description` in `content/seo/page-copy.json`, keyed by path. The H1 on the page does not change.
- Generated pages (transfer courses, doctorates, credit sources, schools, plans): the build tries ordered candidates and picks the first that fits and is unique. It fails the build if none fits.
- `scripts/seo-copy.test.mjs` fails on any indexable page over the limits, or with a duplicate title or description. Signed-in app pages (noindex) are exempt.
