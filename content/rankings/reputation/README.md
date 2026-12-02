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
- **For every college:** the institutional accreditor's own current public list of colleges on warning, probation, notice or show
  cause (SACSCOC roll, HLC Public Disclosure Notices, MSCHE non-compliance list, NECHE list, WSCUC status pages, NWCCU directory
  pages; ACCJC lists no Rankings college), because the Department's export can lag and labels some SACSCOC and NECHE warnings
  “Heightened Monitoring or Focused Review.” Each page or PDF is kept as text in `accreditor-captures/` with `manifest.json` (URL, accessed
  date, SHA-256 of the text and of the downloaded original, quote) and `lists.json` (every listed institution and the Rankings college it
  matches). HLC's and NWCCU's sites block automated downloads from the research box, so those are text captures (hash of the text only).
  `build-legal-record.py` reads the captures and stops if a Rankings college is flagged on its accreditor's list without an open record,
  if an open record is not on the list, or if a list name looks like a Rankings college but is not matched or dismissed.
- **For for-profit colleges and large online colleges:** targeted searches for FTC, state attorney general, Department of Education
  fine and court records.

## Not included
These are listed in `exclusions`: FTC Notices of Penalty Offenses (notices sent to many colleges, not allegations), private
lawsuits, state licensing citations, program-level accreditation and routine accreditor monitoring, actions against a
different college owned by the same company, parent-company SEC matters, and records dated before 2012.

## Updating
1. Download the raw inputs into a research folder outside the repo, and set `LEGAL_RESEARCH_DIR` to it. Re-capture every accreditor list
   (replace the text files in `accreditor-captures/`, then run `python3 scripts/research/accreditor_lists.py --write-manifest <folders holding the downloaded originals>`).
2. Run `scripts/research/legal-dapip-actions.py`, `legal-hcm.py` and `legal-cfpb.py`, then `build-legal-record.py`.
   The Python needs `openpyxl` and `xlrd`.
3. Review each new entry against its source. Copy the output here, run `node scripts/build-school-reputation.mjs`, then run
   the tests.
