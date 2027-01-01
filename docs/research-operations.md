# From a finding to a student decision

[Engineering backlog](https://github.com/jeremyc3434/DegreeSteps/issues/291) · [Intake and release protocol](weekly-research-intake.md) · [Editorial standards](seo-content-review.md)

The Pacific schedule was updated December 25, 2026. The account jobs run independently of GitHub. A registration, report, issue, passing check or deployment job alone does not establish an academic award or publication.

| When | Work |
| --- | --- |
| Monday morning | Identify unanswered student decisions and refresh candidates from comparable search metrics and aggregate usage, when available. |
| Tuesday morning | Research the highest impact gaps with official sources, including transfer to a residential finish. |
| Thursday morning | Check open submissions, stale claims, failed builds, release gaps and academic risks. |
| Friday morning | Publish the internal research brief as a dated GitHub intake and independently review development progress. Allow for different completion times. |
| Daily around 1 pm | The implementation job checks previous work and processes material changes. Wednesday focuses on closing the engineering backlog. Thursday fixes validation gaps. On weekends prioritize urgent corrections, missed runs and post-release verification. |
| Saturday morning | Independent exception review of Friday intake, processing and release evidence. |

## Working through the queue

1. In a full checkout on Node 24 run `node scripts/research-intake.mjs check`, then `node scripts/research-ops.mjs --online` with read-only contents, issues, pull requests and Actions access. The GitHub audit uses fully paginated intake conversations and the latest ten manual main deployment runs. It also checks up to ten older runs in the latest 100 when open research PRs add review records referencing the exact run URL and commit. The release report lists matching PR numbers as candidates. Check older, unlinked and out-of-window releases separately. If the shell has no GitHub access, use the connector to read each issue and every comment and supply a private JSON file with `--input FILE`. Its shape is `{snapshots: [{repository, issue, comments}], releases: [{run, jobs}]}` using GitHub REST fields. Never commit the file. An offline report only covers supplied conversations and releases.
2. The default 28-day Friday delivery check ends yesterday Pacific. Use `--as-of YYYY-MM-DD --through YYYY-MM-DD` to review a completed delivery window. A missing date means no dated issue was found. Check later coverage before recovering it. Never manufacture a backdated issue. A source revision absent from main may already be on an open branch. Check PR bodies, comments and branch ledger before starting a new change. Metadata-only edits may appear here. Use the intake CLI's existing semantic comparison.
3. Run `node scripts/research-impact.mjs --json` to reverse-map source URLs to declared product files, published URLs, pending work and related pages. Incoming leads match on exact source URLs or findings. The audit also maps citations in the current provider directory, articles, guides and school source files to candidate routes, including pages missing from older reviews. It ignores anchor fragments, keeps course query parameters and does not verify whether a candidate route is published. Look beyond these suggestions for indirect uses, especially cross-linked guides and generated data. The same source can support several distinct policies. A deadline means recheck, never automatic invalidation. Review costs, unit types, course versions, cohorts, assessments and program requirements separately. Preserve prior student decisions and earned credit. Flag affected students for review only through approved product behavior.
4. Keep the existing ingestion and review CLI authoritative. Independently verify eligible claims, record dated evidence and any unresolved limits, update the product and canonical page together, then run generators, parity checks, source safety, the full build, core and relevant student journeys. Prefer a substantive refresh to a duplicate. Keep parked work dated. Do not create filler work or comment on unchanged intake.
5. Release review compares exact run, production steps, commit and ledger references. A verified workflow can include unrelated code. Compare actual changed URLs to hosted bytes, approval, retained evidence and source-bound review history. Never assume a partial receipt covers another URL. Use the documented append-only release field and approved deployment gates. Escalate a concrete approval with PR, SHA, tests, staging, scope and risks. Never automatically merge or deploy.

## Trace a change to the plans students see

Run `node scripts/research-impact.mjs --json` and look up the finding’s `planLeads`. For a specific degree, `dependencies.candidatePlanUrls` lists the findings to inspect. The daily audit includes the same leads on new submissions in `changedLeads` and on overdue findings with matches in `duePlanReviews`.

* **Plan rates** follow the source ID to each rate record and its curriculum model IDs. The course index and plan library must agree on revision and model ID. Only a reviewed, published library entry supplies a canonical URL. For example, the Liberty residential rate reaches Psychology through its model ID even though the page uses a different slug. Review `unlistedModelIds` separately.
* **Program sources** include citations and pricing links on the published route.
* **Provider sources** identify plans that use the provider in the starting schedule, including providers without a modeled price. Inspect alternate options and special student rates separately.
* **Course options** follow the catalog URL and use the credit matcher’s provider, code, aliases and listing ID. Check `listingsAtUrl` before interpreting a match. A single university PDF may describe several courses, and other schools can list the same course under different rules.

These lists are review leads only. An empty list can mean a missing source link. Confirm the school, catalog, effective date, unit and applicable requirement before editing a plan. Leave historical evaluations intact. The audit reads public data only and never writes to the planner or ledger.

## Check pending work before opening a branch

The online audit lists open main-targeted PRs that reference an intake number or #291, or use research, intake, receipt or record-release in their branch or title. It compares file names and workflow runs against each exact PR head, then checks that the PR and file count stayed stable. It never checks out pending work. If a PR moves or GitHub truncates a result, rerun the audit. PRs without one of these signals still need manual discovery.

Use `openResearchPulls` to find a draft, a failed check, an exact workflow URL or a PR untouched for seven Pacific calendar days. Look at the current checks and branch protections before proceeding. A missing check needs investigation. Even a successful run says nothing about release approval. `evidenceIssues` identifies changed receipt directories only. Check `receipts.incomplete` for missing or unreadable review patches and `uncheckedReceiptRuns` for references outside the supplied or selected runs. Compare the actual job, hosted URLs and retained manifest before recording a release.

For an unindexed revision, `candidatePRs` lists PR numbers with a matching submission filename. Inspect those immutable bytes and the current source-bound review before reusing a branch. An edit gets a different revision. The audit leaves every unmerged revision in the work queue. Offline inputs may include `pulls` as an array of GitHub REST objects grouped as `{pull, files, runs}`. An omitted PR snapshot produces null coverage, distinct from an empty list.

## Editorial and growth inputs

Run `node scripts/research-brief.mjs` for review copy based on the published benchmark or add `--json` for the structured result. A plan's modeled outside share differs from an institution's maximum and from a student's actual award. Review denominators, source date, selection bias and links before publication. Give each page a student question, sourced answer, example and relevant action. Cover programs, schools, course equivalencies, comparisons, strategy and original reports only where the evidence supports them.

Use `node scripts/research-growth.mjs --help` for private, offline analysis of owner-authorized Search Console CSVs and optional aggregate growth-summary JSON. Keep all exports and analysis outside Git, the workflow and public assets. The endpoint includes the download day in UTC. The report excludes that day even on a later replay. Inspect missing search dates and missing metrics separately. A search period ending on its export date may be partial. Withholding possible identifiers is an extra safeguard. Supply only screened, authorized aggregates. Use only matching properties, dates, search types and filters. Report missing evidence. Rankings suggest what to investigate. Never sum different dimensions or infer student identities, conversion or attribution from aggregate event counts. The workflow needs no analytics credentials.

Read `sourceChecks` even when no freshness PR appeared. The online audit checks the last five scheduled runs of `factory-freshness.yml` on main. The expected week starts on the Monday on or before the audit cutoff in Pacific time. A missing run, a failed build and a report awaiting review require different follow-up. Open the linked job to inspect the failure or compare its report with the approved captures. A successful job alone cannot verify a changed policy. Offline snapshots can include `freshnessRuns` in GitHub's newest-first order. An omitted history produces `null` and an empty history signals a missing check.

The research audit writes counts and a short-lived review artifact only. No owner CMS, credentials for production, external model, outreach or paid service is involved. Its failure is not permission to skip the normal review process.
