# Current program availability in rankings

The rankings builder treats explicit admissions status separately from transfer-map review status. An open degree may have a held or unfinished transfer map. A closed degree must not establish a current format opportunity, degree-level delivery scope, acceleration fact, derivative flexibility fact or accelerated-format inclusion reason.

`isCurrentRankingProgram` in `scripts/build-college-rankings.mjs` checks both `program.status` and optional `program.availability.status`. Explicit upcoming, pending-approval, planned, inactive, closed, discontinued, archived, historical, suspended, teach-out and stale-catalog states are excluded before scopes and facts are created. A conflicting `available` field cannot override an explicit inactive state. Missing admissions status preserves the existing evidence rules; it does not certify current admissions.

For a useful student-facing explanation, an inactive program can include:

```json
{
  "status": "teach-out",
  "availability": {
    "checkedOn": "2026-12-05",
    "note": "This program is closed to new applicants. Other programs at the university are separate.",
    "sourceIds": ["exact-official-catalog-source"]
  }
}
```

The builder requires a named program, a degree level, delivery mode, check date and official sources. It retains those sources in the downloadable data. “Rating & sources” displays the explanation only in the matching degree and delivery cohort. Doctoral notices remain separate from master's notices. An optional `effectiveOn` or `teachOutEndsOn` belongs in the research record only when the source establishes that date. Retrieval date is not a closure date.

Use plan-specific catalog admissions statements over generic application buttons, old subscription prices or an operational financial-aid page. Preserve historical source captures and their dates. Do not rewrite a student's awards, earned credits or progress, remove unrelated university offerings, or infer that credits expired because a program closed.

## NAU correction checked December 5, 2026

The [2026–27 Personalized Learning catalog search](https://catalog.nau.edu/Catalog/results?campus=PERSL&catalogYear=2627&mobile=true) lists three master's programs and no undergraduate programs. The [archived CIT BS](https://catalog.nau.edu/Catalog/details?catalogYear=2324&plan=PLCITBS) specifically closed to new students after summer 2024; this is not a universal cutoff for every historical undergraduate program.

The current [CIT](https://catalog.nau.edu/Catalog/details?catalogYear=2627&mobile=true&plan=PLCITM), [Computer Science](https://catalog.nau.edu/Catalog/details?catalogYear=2627&mobile=true&plan=PLCSMS) and [Organizational Leadership](https://catalog.nau.edu/Catalog/details?catalogYear=2627&mobile=true&plan=PLMOLORGLM) master's listings explicitly close applications and describe continuing China/Beacon students completing by May 31, 2027, without extensions. Generic application links farther down those pages do not reopen the programs.

The corrected source review is in `content/research/coverage-gap-new-cbe-schools-2026-12-01.json`. Complete native page extracts, their exact tool-response receipts, check dates and hashes are retained through the existing connected-web capture format. These extracts do not claim that an origin HTTP response body or status was captured. The original December 1 financial-aid source and price evidence remain historical.

Regression checks cover source reconstruction, original evidence retention, current opportunity exclusion, official notice citations, cohort-specific UI and browser journeys. NAU remains listed through its independent university evidence; its national tuition, campus, athletics, military, accreditation, residency and existing plan actions are preserved.
