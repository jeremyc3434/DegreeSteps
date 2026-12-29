# From a first estimate to a saved plan

The public calculator opens from the home page and [comparison page](https://degreesteps.com/compare/#estimate-savings). Eligible degree pages start with that degree. Schools with reviewed options start with that school selected. Related rankings, guides, transfer and provider pages offer the same calculator. The selected degree links to the standard planner review. Opening an estimate never changes a draft.

## How to interpret the numbers

The public data file is generated from the reviewed undergraduate plan library, public plan pages and current pricing engine. Regenerate with `node scripts/build-savings-assessment.mjs` after an approved data change. The normal build checks the file against those inputs. Compare university-only and transfer routes at the same pace, including subscription term boundaries. Suppress savings where scope or pricing prevents a fair comparison. The range excludes prior credit, financial aid and living costs.

The optional semester-credit answer stays in memory. It illustrates how many of the proposed outside credits might already be satisfied, capped at that route's outside amount. It never grants credit or reduces the displayed price. For quarter and competency programs, and for actual matches, use the course matching tool. The school makes the final decision.

## Comparing plans and saving a result

Budget and timeline are optional. A plan fits a goal across the full range only if its upper estimate is within the requested limit. A range that crosses the limit is a possible fit. The lowest price and fastest time may require different course loads. A partial price cannot establish affordability. Show elapsed months only for a documented term length, including the outside study period. Where term length is unavailable, keep the published terms or sessions. Estimated prior credit never reduces cost or time automatically.

The calculator ranks eligible plans without filtering them out. It checks how many targets each plan could meet, then how many it meets across its full ranges. A degree page starts with the selected program unless a student asks to compare against new targets. The semester-credit scenario helps break ties between comparable plans.

**Email me this estimate** sends the address, selected public program and page, plus the consent fields. The server checks the pair against the current reviewed catalog and generates the quote from its own figures. No calculator answers or local draft travel with it. The message records the current estimate. Its link reopens the latest figures without changing any local work. If email delivery cannot be confirmed, offer the link for copying. The existing one-year expiry, quotas and optional subscription apply. A request alone never starts a series.

**Save to my account** opens the selected worksheet for review. A different existing draft requires a switch decision first. Google or email sign-in can proceed from the save review. A changed draft, an existing linked copy or a confirmation link requires another review before writing. Students can still build without creating an account.

## What to measure

Open [Marketing activity](https://degreesteps.com/owner.html#marketing/activity) in the Owner Console. Compare the same entry points over full UTC days after rollout. Each new signal counts at most once per page load and entry category. A single visitor can trigger multiple signals or return on another device. Earlier dates have no history for new signals. Browser opt-outs, Global Privacy Control, Do Not Track and network failures can suppress counts. The report cannot identify students, reconstruct an individual journey or calculate a unique-student conversion rate.

- Check loading and save errors first. Try the calculator again or reproduce the save with a test account. A student can hit an error and later succeed.
- When there’s no exact match, the calculator offers up to three ways to change the search using reviewed plans. It keeps the original answers and waits for the student to choose. Both a missing match and a recovery can count on the same page.
- Form and result exits track closing the calculator or leaving the page before continuing. Switching tabs does not count. An empty result or a loading error has its own counter. A course review is a separate next step.
- Plan selections measure clicks. A worksheet display requires a usable mapped worksheet and can include a return visit. These counters cover different pages. Subtracting one from the other will give a misleading estimate of lost students.
- An email link open, a save request, leaving to sign in, returning, cancelling and a failed save have separate counters. A successful save requires a confirmed account write, including saves from My Account. Closing the dialog after requesting an email link can count as a dismissal. A link request alone never confirms an account save.

In [Email signups](https://degreesteps.com/owner.html#marketing/email), Calculator estimates uses the estimate-specific consent record. A direct request from a degree page remains separate. Addresses can overlap across sources. Confirmed sends, link-only requests and active update subscribers measure different outcomes.

For a returning student, My plan shows the current course or next checklist task with the plan's existing progress and estimates. Signing in and saving are optional. An email link first opens the plan review. Check the conflict screen when that browser already has work.

## Where a student goes next

A reviewed pair can open directly in comparison from a guide or the degree finder. Comparison and course previews leave the current draft unchanged. When a guide lacks a reviewed pair, offer clearly labeled options. Skipping the prior-credit question means “later.” Only an explicit answer records no prior credits.

A successful private save offers a next step based on the current worksheet, course list or pace. My account uses the worksheet's progress rules and separates courses in progress from credit awaiting school review. The full worksheet stays available. Hide outside-study estimates when a school requires transfer before the first term and enrollment is unknown or already underway.

## Article and guide next steps

Marketing activity and the management Growth panel show **Planner links clicked** and **Course browser links clicked** separately from plan starts, estimate selections and course saves.

The browser observes an unblocked native click on a main-content link on a `/guides/` or `/blog/` article with the `article` growth context. Planner destinations are the same-origin `/start.html`, `/portal.html`, `/programs.html` and `/plan.html`; the course-browser destination is `/courses.html`. Header/footer navigation, downloads, hidden or disabled links, other origins, and the savings calculator are excluded. Calculator actions keep their existing dedicated events.

Each destination category counts at most once per page load. Clicking a link does not establish that the destination loaded, a plan started, or a course was saved. Repeated page loads can count again. Counters begin at rollout and do not reconstruct earlier activity. They cannot rank individual articles or attribute students to search queries.

Only `{event: "editorial_planner_clicked", context: "article"}` or `{event: "editorial_courses_clicked", context: "article"}` is sent. Link text, source and destination URLs, query parameters, plan IDs and student details are not transmitted or retained for these counters. Existing opt-out, DNT, GPC, bot checks, quotas and retention still apply. There is no new storage key or cross-page measurement.

Deploy only after migration 0039 has been reviewed and applied in staging, then production through the normal owner-controlled release. See [release checks](editorial-next-step-release.md).

## Measuring the first useful action

In Marketing activity, each row starts with the event on its left. A browser adds a paired count only when it observes the second action afterward on the same UTC day. Each pair can count once per day. A browser can start in the middle of the journey. Never subtract totals from adjacent rows. For example, a student signed in with Google can save without an email confirmation.

- The two-minute goal runs from the first eligible public visit to a usable, non-example catalog worksheet in the same tab. This includes reopened plans. A new tab, missing timer or midnight can hide a quick result.
- Degree results include a filtered finder list or a matching estimate. Email returns include immediate email signup and signed-in returns through the confirmation flow. These can include existing accounts and omit confirmations outside the planning flow.
- After an account save, count a next button click separately from an action such as choosing a course, marking it in progress, completing a first task or setting a weekly pace. Some saves have no next button.
- Day 7 and day 30 are counts on the return date relative to the first observed save in a 30-day window. There is no linked cohort denominator. Wait for the full window before interpreting them.
- The optional button test varies wording only on the plan review action. The browser chooses A or B with equal probability once per UTC day. Compare each arm's clicks with its own displayed buttons over full weeks. Check error counts and planning actions alongside the results. No automatic winner or personalization is applied.
- The [uncoached student test](https://degreesteps.com/student-test.html) asks for optional timing and clarity feedback. Share the link and sample data with volunteers. Let them work without coaching, then have them preview and share only the feedback they choose. Compare what they describe with the aggregate patterns before changing the default.

Browser storage keeps daily flags, a local tab clock and a save day. The server receives only fixed event names and the workspace category for these steps. Browser privacy signals and the privacy page's opt-out disable these counters. Shared or cleared storage, new devices, repeated visits on different days, missing requests and browser clocks limit interpretation.

Owner Console → Course help separately counts accounts with a completed free request and a first verified one-time payment recorded later in the configured Stripe mode. Uses receipt times, excludes subscriptions, reports refunds separately and leaves payment counts unavailable when disabled. This aggregate never joins billing identities to browser activity.

## Planning tips

The series starts off in both environments. It requires an explicit choice for a saved, unfinished plan in My account, a confirmed address and the current consent version. A plan link, saved guide, change alert or prior account never enrolls anyone. A student can stop from My account even while sending is paused, or use the unsubscribe link in any tip. No existing list is backfilled.

Before a separate activation, confirm the verified sender, valid postal address, Resend secret and shared daily cap. The production Worker uses `EMAIL_SITE_ORIGIN=https://degreesteps.com`. Enable with a reviewed change to `WELCOME_EMAILS_ENABLED` from `"0"` to `"1"` in `wrangler.jsonc` and the normal release gate. Leave staging off. Set the production flag back to `"0"` to pause enrollment and delivery. Keep unsubscribe and expiry active.

The message depends on whether the selected item is a course list or a degree and whether any courses are marked finished. Moving from a list to a degree ends the old series. No consent carries over.

The scheduled Worker checks for tips on days 2, 5, 10 and 21. It skips missed days and shares the email quota. It retains a minimal planning snapshot, without course names, documents or notes. The signed-in portal reconciles the selected plan on save and settings load. Direct edits outside the portal in Supabase are invisible to the scheduler until a signed-in sync. Use the portal to manage or remove a plan. Ended series clear address and plan details and expire after 90 days.

## Homepage and degree matches

The homepage offers a shortcut when this browser has a plan, outline or course list. It keeps school names, course details and notes off the public page. Explore other degrees reopens search. On a shared device the shortcut signals that work exists. It does not authenticate a student or fetch an account.

Help me choose loads the public savings catalog on demand. Students choose a subject and degree level, a format and a priority. Up to three reviewed undergraduate plans appear. Filters stay exact. A missing price or timeline cannot win that comparison. Price and time use the higher end of each complete estimate. Transfer compares the mapped outside share within each degree’s own units. The school makes the final credit decision. The broader finder labels its different starting-price or earliest-finish sort on the way out. Opening a different plan requires review before changing the draft.

The questions use temporary page state. Following the full finder link passes selected filters in its URL. The Growth dashboard counts guided_quiz_started and guided_results in the home context once per page for each event when measurement is enabled. Neither event sends answers. These are counts of activity. Use the ordered milestones for the two-minute check.

## Release checks

Use `npm run build`, `npm test` and `npm run check:source`. Run the Chromium fixtures `homepage-browser.test.cjs`, `home-match-browser.test.cjs`, `estimate-email-browser.test.cjs`, `estimate-account-browser.test.cjs`, `growth-journey-browser.test.cjs`, `account-browser.test.cjs`, `plan-email-browser.test.cjs`, `savings-assessment-browser.test.cjs`, `plan-return-browser.test.cjs` and `welcome-settings-browser.test.cjs` with Playwright available and CHROMIUM_PATH set. They isolate network requests. Migration 0030 preserves historical event counts. Migration 0031 adds empty tables for the new series. Migration 0032 expands the allowed events and copies existing counts intact. Migration 0033 preserves prior counts and restricts the new ordered steps to the workspace without identifiers. The new events accept only the event name and entry category. The staging and production checks require the exact built assets on the host. Check both before announcing availability.

