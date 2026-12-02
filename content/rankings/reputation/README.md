# Legal and regulatory record (Rankings context)

`legal-actions.json` is the reviewed record behind the collapsed “Legal and regulatory record” on Rankings cards, in the
Rating & sources dialog and on school pages. `scripts/build-school-reputation.mjs` validates it and publishes it inside
`dist/data/school-reputation.json`.

**It never affects ratings.** The ranking engine (`dist/rankings-engine.js`) does not read this file or
`school-reputation.json`. The optional “Official legal and regulatory record” filter runs after ranking, so it hides
colleges without renumbering the rest. `rankings-legal-record.test.cjs` and `rankings-reputation-browser.test.cjs` pin this.

## What counts as a record
Only official sources are used: the FTC, the CFPB, state attorneys general and courts, the U.S. Department of Education
(borrower-defense discharges, fines, audits, and Federal Student Aid heightened cash monitoring), institutional
accreditors (public sanctions: warning, probation, show cause, notice) and the SEC. Each entry has:

- `date`, `agency`, a one-line plain `summary` and a `title`
- `status`: `open`, `settled`, `resolved` or `closed`, plus `statusDetail` and `amount` when the source states one
- `url` to the official document or page, a short `quote` from it, the `accessed` date and the file's `sha256`
- `recheckBy`: open items are rechecked by March 1, 2027 (heightened cash monitoring by January 15, 2027, after the next
  quarterly list), and everything else by December 1, 2027
- `older: true` for settled, resolved or closed records whose last event is more than five years old
- `noAdmission: true` when the source says there was no admission or no finding; the quote shows that language

When nothing turns up, the school's state is `none-found` and its `sourcesChecked` list is shown. That means none was
found in those sources, not that none exists.

## Sources checked
- **For every college:** the Department of Education DAPIP accreditation-actions export, the 46 Federal Student Aid heightened
  cash monitoring lists (March 2015 to June 2026), a CFPB enforcement search by name and parent company, *Sweet v. Cardona*
  Exhibit C, and the Federal Student Aid borrower-defense announcements.
- **For colleges added in December 2026 (and Sullivan University, corrected by the same check):** the institutional accreditor's own public
  list of colleges on warning, probation, notice or show cause (SACSCOC roll, NECHE, HLC, MSCHE and WSCUC pages), because the Department's
  export can lag and labels some SACSCOC and NECHE warnings “Heightened Monitoring or Focused Review.” Backlog: run the same read for the
  other colleges.
- **For for-profit colleges and large online colleges:** targeted searches for FTC, state attorney general, Department of Education
  fine and court records.

## Not included
These are listed in `exclusions`: FTC Notices of Penalty Offenses (notices sent to many colleges, not allegations), private
lawsuits, state licensing citations, program-level accreditation and routine accreditor monitoring, actions against a
different college owned by the same company, parent-company SEC matters, and records dated before 2012.

## Updating
1. Download the raw inputs into a research folder outside the repo, and set `LEGAL_RESEARCH_DIR` to it.
2. Run `scripts/research/legal-dapip-actions.py`, `legal-hcm.py` and `legal-cfpb.py`, then `build-legal-record.py`.
   The Python needs `openpyxl` and `xlrd`.
3. Review each new entry against its source. Copy the output here, run `node scripts/build-school-reputation.mjs`, then run
   the tests.
