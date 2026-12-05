# Liberty associate shared-award adoption

Accounting A.A., Apologetics A.A. and Religion A.A. now reuse the existing reviewed Liberty online undergraduate receiving-award bundle. This extends usable, source-linked choices in three existing degree outlines. It does not introduce a new degree, certify an entire accelerated pathway, or award a student credit.

The cohort reconciles five existing option IDs: Study.com Biology 101 / SDCM-0001 → BIOL 101 in all three programs, and Sophia U.S. History I / SOPH-0022 → HIUS 221 in Apologetics and Religion. Their exact requirement placements remain tied to each program's existing named general-education choice. A course accepted by Liberty still cannot fill an unrelated major, restricted elective, laboratory or institutional-only requirement.

Biology 101's independent ACE version-5 identity was already reviewed on November 18, 2026. It carries three original semester credits, a May 1, 2026–April 30, 2029 recommendation period, a lower-division level and a minimum score of 70. Liberty's separate official online Study.com guide supplies the three-credit BIOL 101 receiving award. The newly added scope does not change the original identity, recommendation dates, receiving quantity or personal award status.

The three degree-completion text captures were actually retrieved November 20. Their original timestamps, HTTP status metadata and extracted-text hashes are retained and checked. December 5 is the scope-adoption review date, not a new retrieval date. The original eleven-program shared policy packet remains unchanged. The new explicit scope packet adds only the three named 2026–27 online associate ledgers.

The shared bundle contains 17 independent provider identities and 34 level-scoped receiving awards across 14 explicit programs. Those are research components, not counts of complete degrees. Exact named placement and the existing unrestricted-elective rules remain the only supported joins; university-only, wrong-catalog, campus and graduate requirements cannot inherit this scope extension.

Run the bounded writers before the root factory refresh:

```sh
node scripts/build-liberty-shared-awards.mjs
node scripts/adopt-liberty-shared-awards-2026-12-05.mjs
node scripts/build-liberty-shared-awards.mjs --check
node scripts/adopt-liberty-shared-awards-2026-12-05.mjs --check
```

The adoption writer composes the reviewed bundle upstream into canonical Liberty kits, preserving every existing requirement, policy, prerequisite and option ID. Recomposition must be idempotent. A conflicting existing provider version or credit fact is retained for separate review; it is never silently replaced. No global registry, runtime student record or publication flag is written by this command.

Source definitions stay with their original program or shared provider when already visible to the compiler. Only a genuinely new shared source alias is added at school scope. The cohort regression runs the actual factory verifier over the full Liberty kit and deliberately introduces program/provider source duplicates to prove that the duplicate-source guard remains active.

Independent review found that five newly published options still carried warnings from their earlier conditional research. The Liberty-only writer now reconciles those exact five options: verified Biology source quantities/windows and the reviewed associate-degree HIUS placement are no longer described as missing. It retains completion-date applicability, grades, residency, nonduplication, university prerequisites, current charges, proctoring and individual approval. The earlier condition-library text remains intact for historical and unrelated entries.

All three retained ledgers remain 60-credit planning scenarios with 15 institutional credits, a 45-credit overall outside ceiling and their original major-residency denominators. UNIV 104's zero/three-credit treatment and the associated published sequence differences remain unresolved. CLI admission, academic-transcript and geographic eligibility stay separate and conditional. The Business A.A./B.S. BUSI 105 offering/prerequisite conflict is unchanged. These issues prevent claiming new complete enrollment-ready plans from this cohort alone.

The parent batch must run the normal factory refresh, source/freshness checks, publication assessment, academic preservation and relevant student journey QA. Count any newly complete plans only from that resulting assessment; a scope extension or successful compile does not approve them.
