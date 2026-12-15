# From a first estimate to a saved plan

The public calculator opens from the home page and [comparison page](https://degreesteps.com/compare/#estimate-savings). Eligible degree pages start with that degree. Schools with reviewed options start with that school selected. Related rankings, guides, transfer and provider pages offer the same calculator. The selected degree links to the standard planner review. Opening an estimate never changes a draft.

## How to interpret the numbers

The public data file is generated from the reviewed undergraduate plan library, public plan pages and current pricing engine. Regenerate with `node scripts/build-savings-assessment.mjs` after an approved data change. The normal build checks the file against those inputs. Compare university-only and transfer routes at the same pace, including subscription term boundaries. Suppress savings where scope or pricing prevents a fair comparison. The range excludes prior credit, financial aid and living costs.

The optional semester-credit answer stays in memory. It illustrates how many of the proposed outside credits might already be satisfied, capped at that route's outside amount. It never grants credit or reduces the displayed price. For quarter and competency programs, and for actual matches, use the course matching tool. The school makes the final decision.

## What to measure

Open [Marketing activity](https://degreesteps.com/owner.html#marketing/activity) in the Owner Console. Compare the same entry points over full UTC days after rollout. Each new signal counts at most once per page load and entry category. A single visitor can trigger multiple signals or return on another device. Earlier dates have no history for new signals. Browser opt-outs, Global Privacy Control, Do Not Track and network failures can suppress counts. The report cannot identify students, reconstruct an individual journey or calculate a unique-student conversion rate.

- Check loading and save errors first. Try the calculator again or reproduce the save with a test account. A student can hit an error and later succeed.
- When there’s no exact match, the calculator offers up to three ways to change the search using reviewed plans. It keeps the original answers and waits for the student to choose. Both a missing match and a recovery can count on the same page.
- Form and result exits track closing the calculator or leaving the page before continuing. Switching tabs does not count. An empty result or a loading error has its own counter. A course review is a separate next step.
- Plan selections measure clicks. A worksheet display requires a usable mapped worksheet and can include a return visit. These counters cover different pages. Subtracting one from the other will give a misleading estimate of lost students.
- An email link open, a save request, leaving to sign in, returning, cancelling and a failed save have separate counters. A successful save requires a confirmed account write, including saves from My Account. Closing the dialog after requesting an email link can count as a dismissal. A link request alone never confirms an account save.

For a returning student, My plan shows the current course or next checklist task with the plan's existing progress and estimates. Signing in and saving are optional. An email link first opens the plan review. Check the conflict screen when that browser already has work.

## Planning tips

The series starts off in both environments. It requires an explicit choice for a saved, unfinished plan in My account, a confirmed address and the current consent version. A plan link, saved guide, change alert or prior account never enrolls anyone. A student can stop from My account even while sending is paused, or use the unsubscribe link in any tip. No existing list is backfilled.

Before a separate activation, confirm the verified sender, valid postal address, Resend secret and shared daily cap. The production Worker uses `EMAIL_SITE_ORIGIN=https://degreesteps.com`. Enable with a reviewed change to `WELCOME_EMAILS_ENABLED` from `"0"` to `"1"` in `wrangler.jsonc` and the normal release gate. Leave staging off. Set the production flag back to `"0"` to pause enrollment and delivery. Keep unsubscribe and expiry active.

The scheduled Worker checks for tips on days 2, 5, 10 and 21. It skips missed days and shares the email quota. It retains a minimal planning snapshot, without course names, documents or notes. The signed-in portal reconciles the selected plan on save and settings load. Direct edits outside the portal in Supabase are invisible to the scheduler until a signed-in sync. Use the portal to manage or remove a plan. Ended series clear address and plan details and expire after 90 days.

## Release checks

Use `npm run build`, `npm test` and `npm run check:source`. Run the Chromium fixtures `growth-journey-browser.test.cjs`, `account-browser.test.cjs`, `plan-email-browser.test.cjs`, `savings-assessment-browser.test.cjs`, `plan-return-browser.test.cjs` and `welcome-settings-browser.test.cjs` with Playwright available and CHROMIUM_PATH set. They isolate network requests. Migration 0030 preserves historical event counts. Migration 0031 adds empty tables for the new series. Migration 0032 expands the allowed events and copies existing counts intact. The new events accept only the event name and entry category. The staging and production checks require the exact built assets on the host. Check both before announcing availability.
