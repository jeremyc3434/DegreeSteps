# College opportunity research

The national snapshot was checked on **2026-11-30**. It combines the official IPEDS **HD2025** active degree-granting directory, **IC2025** institutional characteristics for **2025–26**, and **COST1_2024** reported tuition and required fees for **2024–25**. [The source manifest](national/source-manifest.json) records the exact NCES URLs, SHA-256 hashes, dates and byte counts. Official XLSX variable definitions and code labels are retained as scoped excerpts in [national-facts.json](national/national-facts.json).

The public list is curated for relevant transfer, prior-learning and accelerated-study strategies; it does not publish the full national directory. Inclusion requires positive regional institutional-accreditation evidence, an exact institutional identity, and either reviewed receiving-institution policy, a documented self-paced/competency format, or a current provider-published partnership research lead. Provider-only leads are labelled and do not establish college credit acceptance. Historical HFCC-only entries and unresolved name/branch ambiguities remain research-only. There is no numerical quota, tuition cutoff or template-availability requirement.

The committed national canonical JSON remains a research backbone and supports offline builds. Raw ZIPs and dictionaries are retained locally in `national/sources/` for refresh and audit, and are excluded from Git by the repository's export-archive safety rule. CI does not require those archives.

For a source refresh, download the five files named in the source manifest into `content/rankings/national/sources/`, inspect their reporting periods, then run:

```sh
node scripts/import-rankings-national.mjs
node scripts/build-college-rankings.mjs
node scripts/build-college-rankings.mjs --check
node --test --test-isolation=none college-rankings-engine.test.cjs college-rankings-build.test.mjs scripts/import-rankings-national.test.mjs
```

`node scripts/import-rankings-national.mjs --check` additionally verifies the canonical import against the optional retained archives. It performs no network requests. A new reporting year requires an explicit source and rubric review; the importer does not substitute another price cohort.

The canonical schema contains `schools`, shared sources, official field definitions and shared military evidence definitions. The public index adds local policy evidence, exact plan actions, separate accreditation evidence and shared fact definitions; `DegreeCollegeRankings.rank/profile` resolves these definitions into sourced facts. Institution IDs remain distinct, including campus and branch records. Unresolved parent/branch plan actions are listed separately rather than assigned by guesswork.

Only `R` (reported) tuition and fee values enter the price benchmark; imputed prices remain unknown, and legitimate reported zero is preserved. The cost signal uses the same historical annual average tuition-plus-required-fee cohort for full-time out-of-state undergraduates across school format filters. It is not an online-program quote, net price, CBE subscription, graduate price or remaining-degree cost. Undergraduate distance options do not establish a particular associate or bachelor degree's format. An institution's report that not all programs are completely through distance education supports a preliminary campus opportunity, without establishing a named teaching campus, housing or program access.

Military credit, contact, veteran organization and Yellow Ribbon inputs stay separate. DoD MOU membership is a badge, not evidence of a tuition discount or VA eligibility. Missing codes stay unknown; VET2/VET4 lack frequency-code rows in the retained 2025 dictionary, so only their positive checkbox selections are reported. Accreditation is separate from the opportunity score and does not supply reputation or outcome points.

Provisional ratings use fixed weights with an explicit neutral 50 prior for unknown dimensions, plus evidence coverage and a sensitivity interval. Associate, bachelor and graduate cohorts remain separate. Plan availability never changes a school's rating. The expansion queue is an owner research backlog with editorial degree-family priorities, not measured demand or an automatic job. Existing academic evidence, school confirmation and publication gates remain unchanged; these artifacts do not publish or alter degree maps.

## Regional accreditation gate (all levels)

`scripts/build-accreditation-gate.mjs --check` runs in every build. Every school shown on DegreeSteps (Rankings, plans, the program directory, school pages, cost comparisons, campus facts, plan starters and doctoral programs) must resolve to one IPEDS institution with an active DAPIP institutional accreditation from ACCJC, HLC, MSCHE, NECHE, NWCCU, SACSCOC or WSCUC. National-only accreditation does not pass. Names that are not exact IPEDS or Rankings names need a reviewed pin in `content/accreditation/school-identities.json`. The result, with each accreditor, DAPIP profile link and check date, is `dist/data/accreditation-gate.json`. Relevant colleges hidden from Rankings by the gate are listed in `college-rankings.json` under `accreditationGate.hidden`, not silently dropped.
