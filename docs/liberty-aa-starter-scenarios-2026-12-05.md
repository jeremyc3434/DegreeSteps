# Liberty associate starting plans

The requirements-only adapter adds Accounting, Apologetics and Religion online A.A. starting plans for the 2026–2027 catalog. Each degree has one public card. Its default snapshot includes all 63 planning credits, including three-credit UNIV 104. A separate 60-credit snapshot is available only when a student selects **Liberty confirmed my UNIV104 waiver**. This is a proposed private planning scenario; the selection does not grant a waiver or award credit.

The original 60-credit canonical program files, model IDs, option IDs, ledgers and saved academic history remain unchanged. These starters are separate from fully mapped and approved pathways. Every course-choice array is empty. General education and accounting electives use the official category labels, so a proposed BIOL 101, ETHC 101 or ACCT 311 selection is not turned into a mandatory course.

`scripts/liberty-aa-starter-scenarios.mjs` exports `buildLibertyAAStarterScenarios()`. It returns the seed IDs `seed-liberty-accounting-aa-online`, `seed-liberty-apologetics-aa-online` and `seed-liberty-religion-aa-online`, each with a `snapshot` and a single `univ104-waived` variant. The main starter builder owns wrapping and publishing those records; the adapter writes no generated or canonical model files.

## Source and quantity checks

The separate reviewed packet is [associate-starter-scenarios-reviewed-2026-12-05.json](../content/curricula/snapshots/liberty/associate-starter-scenarios-reviewed-2026-12-05.json). It retains actual November 20 degree-page capture hashes, retrieval dates and source-specific quotes. The adapter verifies those against retained capture bodies and metadata, and binds the unchanged original 60-credit ledger to its reviewed digest.

- Apologetics: 39 general education credits including UNIV 104, plus 24 major credits, equals the printed 63-credit course sequence.
- Religion: the same 39 +24 allocation matches the upper end of its printed 60–63-credit sequence.
- Accounting: 39 general education credits including UNIV 104, plus 27 major/foundational credits, minus the three-credit BUSI 201 information-literacy overlap, with zero extra free electives, equals 63. A separate eligible math course stays in the outline, and BUSI 230 is counted only in the major. The adapter does not assert that BUSI 230 appears on the separately approved online math list or count it twice.

The current degree pages place UNIV 104 in their suggested first semester and list 0–3 credits. They do not establish this particular student's waiver. An older official sample syllabus is retained as a research lead only; it is not promoted to a current automatic exemption rule. The default row is not marked university-only because these degree sources do not explicitly establish that restriction.

## Transfer capacity

The current full undergraduate catalog, captured December 1, states that at least 25% of the credits required for an associate degree and at least 25% of its major component must be completed at Liberty. The packet binds the exact quote, source URL and extracted-body hash. The catalog's separately scoped military 75% statement is not used as a general policy.

The 63-credit scenario therefore uses an arithmetic institutional floor of 15.75 and an outside ceiling of 47.25. The 60-credit scenario retains 15 and 45. These figures are necessary bounds from the published percentage, not printed fractional university awards or a promise that individual course sizes will fit. The degree-page 15-credit floor still applies. No rounding rule is invented. The separate major basis remains 27 for Accounting and 24 for the other two degrees, at 25% institutionally. No aggregate alternative-credit cap or blanket provider acceptance is asserted.

Christian Leaders Institute eligibility and original source-quantity holds remain independent. Accounting BUSI301's BUSI105 prerequisite/offering question remains visible. Religious-course waivers, finish dates and one-year completion are not assumed.

## Verification

Run `node scripts/liberty-aa-starter-scenarios.test.mjs`. Six tests cover complete 63-credit outlines, explicitly conditional 60-credit variants, category labels and overlaps, exact capacity arithmetic, source/ledger tampering and preservation of historical academic records. The shared-award cohort tests separately verify the five adopted receiving awards and removal of superseded research warnings without removing personal prerequisites, costs or eligibility conditions.
