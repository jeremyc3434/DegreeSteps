#!/usr/bin/env python3
"""Build public institutional-accreditation facts from retained official sources.

This importer is offline: downloads must be retained separately. IPEDS provides
identity keys only, never evidence of accreditation. No fuzzy identity matching
or parent/branch accreditation propagation is permitted.
"""

import argparse
from collections import Counter, defaultdict
import csv
from datetime import date, datetime
import hashlib
import io
import json
import re
import unicodedata
import zipfile
from pathlib import Path
from urllib.parse import urlparse


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "content/rankings/accreditation"
AGENCY_SOURCE_URL = "https://www.ed.gov/laws-and-policy/higher-education-laws-and-policy/college-accreditation/institutional-accrediting-agencies"
AGENCIES = {
    "ACCJC": "Accrediting Commission for Community and Junior Colleges",
    "HLC": "Higher Learning Commission",
    "MSCHE": "Middle States Commission on Higher Education",
    "NECHE": "New England Commission of Higher Education",
    "NWCCU": "Northwest Commission on Colleges and Universities",
    "SACSCOC": "Southern Association of Colleges and Schools Commission on Colleges",
    "WSCUC": "WASC Senior College and University Commission",
}
AGENCY_IDS = {"8": "ACCJC", "4": "HLC", "1": "MSCHE", "2": "NECHE", "6": "NWCCU", "7": "SACSCOC", "10": "WSCUC"}
DAPIP_URL = "https://ope.ed.gov/dapip/api/downloadFiles/accreditationDataFiles"
DAPIP_REQUEST = {"CSVChecked": True, "ExcelChecked": False}
DAPIP_SOURCE_ID = "usdoe-dapip-2026-11-30"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def key(value):
    return re.sub(r"[^a-z0-9]", "", str(value).lower())


def normalized_name(value):
    return " ".join(unicodedata.normalize("NFC", str(value)).casefold().split())


def host(url):
    parsed = urlparse(url if "://" in url else "https://" + url)
    return (parsed.hostname or "").lower().removeprefix("www.")


def zip_csv(path, filename):
    with zipfile.ZipFile(path) as archive:
        member = next((name for name in archive.namelist() if name.lower().endswith(filename.lower())), None)
        if member is None:
            raise ValueError(f"Missing required {filename} in {path}")
        raw = archive.read(member)
    text = raw.decode("utf-8-sig", errors="strict")
    return list(csv.DictReader(io.StringIO(text)))


def read_hd(path):
    return zip_csv(path, "hd2025.csv")


def agency_code(name):
    """Only explicit observed agency names, never a generic accreditation phrase."""
    value = key(name)
    for code, canonical in AGENCIES.items():
        if value == key(canonical) or value == key(canonical + " (" + code + ")"):
            return code
    aliases = {
        "southernassociationofcollegesandschoolscommissiononcolleges": "SACSCOC",
        "westernassociationofschoolsandcollegesseniorcollegeanduniversitycommission": "WSCUC",
        "westernassociationofschoolsandcollegesaccreditingcommissionforcommunityandjuniorcolleges": "ACCJC",
    }
    return aliases.get(value)


def iso_date(value):
    if not value:
        return None
    return datetime.strptime(value.split(" ")[0], "%m/%d/%Y").date().isoformat()


def relationship_key(row):
    return tuple(row[k] for k in ("DapipId", "AgencyId", "ProgramId", "SequentialId"))


def matching_units(location, hd_by_id, hd_by_ope):
    """An explicit UNITID wins; missing/stale IDs never trigger a parent lookup."""
    value = location["IpedsUnitIds"].strip()
    if value:
        pieces = [part.strip() for part in value.split(",")]
        if not all(re.fullmatch(r"\d{6}", part) for part in pieces):
            return [], "invalid-explicit-unitid"
        return [unit for unit in pieces if unit in hd_by_id], "exact-ipeds-unitid"
    ope = location["OpeId"].strip()
    if re.fullmatch(r"\d{8}", ope) and len(hd_by_ope.get(ope, [])) == 1:
        return [hd_by_ope[ope][0]["UNITID"]], "exact-eight-digit-opeid"
    return [], "no-unique-explicit-identifier"


def relationship_status(row, actions, as_of):
    start, end = iso_date(row["AccreditationDate"]), iso_date(row["AccreditationEndDate"])
    if row["AccreditationStatus"] != "Accredited":
        return "reported-not-accredited", "The registry relationship is not marked Accredited."
    if start and start > as_of:
        return "reported-not-yet-effective", "The reported accreditation start date is after the snapshot date."
    if end and end <= as_of:
        return "reported-ended", "The reported accreditation end date is on or before the snapshot date."
    # A ReviewDate is a review appointment, not an accreditation expiration.
    terminal_dates = [a["date"] for a in actions if a["date"] and (a["description"].startswith("Loss of Accreditation") or a["description"] == "Institution Closed")]
    affirming_dates = [a["date"] for a in actions if a["date"] and (a["description"] in ("Renewal of Accreditation", "Initial Accreditation") or a["description"].startswith("Accreditation Reaffirmed:"))]
    if terminal_dates and max(terminal_dates) > max(affirming_dates, default=""):
        return "reported-record-conflict", "A later loss/closure action conflicts with an Accredited record lacking an end date; excluded from documented-active eligibility."
    return "reported-active", "The relationship is marked Accredited, has begun, and has no effective end date or unresolved later loss/closure action."


def parse_dapip(hd_rows, locations, relationships, action_rows, as_of):
    """Join source rows by DAPIP ID, then exact explicit public institution IDs."""
    hd_by_id = {r["UNITID"]: r for r in hd_rows}
    hd_by_ope = defaultdict(list)
    for row in hd_rows:
        if re.fullmatch(r"\d{8}", row["OPEID"]):
            hd_by_ope[row["OPEID"]].append(row)
    by_location = {row["DapipId"]: row for row in locations}
    if len(by_location) != len(locations):
        raise ValueError("Duplicate DAPIP location identifiers require explicit source review.")
    actions = defaultdict(list)
    for row in action_rows:
        if row["AgencyId"] not in AGENCY_IDS or row["ProgramId"] != "1":
            continue
        action_date = iso_date(row["ActionDate"])
        if action_date and action_date <= as_of:
            actions[relationship_key(row)].append({"description": row["ActionDescription"], "date": action_date, "endDate": iso_date(row["EndDate"])})
    by_unit, unmatched, counters = defaultdict(list), [], Counter()
    for row in relationships:
        code = AGENCY_IDS.get(row["AgencyId"])
        if not code or row["ProgramId"] != "1" or row["ProgramName"] != "Institutional Accreditation":
            continue
        counters["regionalInstitutionalRelationships"] += 1
        location = by_location.get(row["DapipId"])
        if not location:
            counters["missingLocationRows"] += 1
            continue
        units, basis = matching_units(location, hd_by_id, hd_by_ope)
        if not units:
            counters["unmatchedRelationships"] += 1
            continue
        source_actions = sorted(actions[relationship_key(row)], key=lambda a: (a["date"] or "", a["description"], a["endDate"] or ""))
        status, reason = relationship_status(row, source_actions, as_of)
        parent = location["ParentDapipId"] if location["ParentDapipId"] not in ("", "-") else None
        url = "https://ope.ed.gov/dapip/#/institution-profile/" + ((parent + "/") if parent else "") + row["DapipId"]
        # Retain only fields necessary to audit institutional scope and status;
        # administrator names, emails, phone numbers and action justifications
        # from the public export are intentionally omitted.
        agency = {
            "code": code, "name": AGENCIES[code], "sourceAgencyName": row["AgencyName"], "agencyId": row["AgencyId"],
            "dapipId": row["DapipId"], "status": status, "statusBasis": reason, "statusRaw": row["AccreditationStatus"],
            "accreditationDate": iso_date(row["AccreditationDate"]), "initialDateFlag": row["InitialDateFlag"],
            "endDate": iso_date(row["AccreditationEndDate"]), "reviewDate": iso_date(row["ReviewDate"]),
            "endingActionId": row["EndingActionId"] or None, "sequentialId": row["SequentialId"],
            "locationName": location["LocationName"], "locationType": location["LocationType"], "parentDapipId": parent,
            "parentName": location["ParentName"] if parent else None, "url": url, "sourceIds": [DAPIP_SOURCE_ID],
            "matchBasis": basis, "sourceUnitIds": location["IpedsUnitIds"], "sourceOpeId": location["OpeId"] or None,
            "latestActions": [a for a in source_actions if a["date"] == source_actions[-1]["date"]] if source_actions else [],
        }
        for unit in units:
            item = dict(agency)
            item["identityWarnings"] = ["DAPIP and IPEDS OPEIDs differ; the explicit DAPIP UNITID identifies this institution."] if location["OpeId"] and location["OpeId"] != hd_by_id[unit]["OPEID"] else []
            by_unit[unit].append(item)
            counters[status] += 1
    records = []
    for unit, agencies in sorted(by_unit.items(), key=lambda item: int(item[0])):
        agencies.sort(key=lambda a: (a["code"], a["dapipId"], a["sequentialId"], a["accreditationDate"] or ""))
        active = [a for a in agencies if a["status"] == "reported-active"]
        scopes = active or agencies
        status = "reported-active" if active else "reported-record-conflict" if any(a["status"] == "reported-record-conflict" for a in agencies) else "reported-no-active-regional-record"
        records.append({"unitId": int(unit), "institutionName": hd_by_id[unit]["INSTNM"], "regionalInstitutionalAccreditation": {
            "status": status, "checkedOn": as_of, "sourceIds": [DAPIP_SOURCE_ID], "matchBasis": ", ".join(sorted({a["matchBasis"] for a in scopes})),
            "scope": "Institutional accreditation reported for the exact DAPIP institution or listed location, joined by its explicit UNITID or unique full eight-digit OPEID. Parent accreditation is not propagated. Program accreditation and professional licensure are not established.",
            "agencies": agencies,
        }})
    counters["mappedInstitutions"] = len(records)
    counters["reportedActiveInstitutions"] = sum(r["regionalInstitutionalAccreditation"]["status"] == "reported-active" for r in records)
    return records, dict(counters)


def profile_fallback(hd_rows, evidence):
    records, sources, unmatched = [], {}, []
    for profile in evidence["records"]:
        matches = [r for r in hd_rows if normalized_name(r["INSTNM"]) == normalized_name(profile["institutionName"])
                   and any(host(s["url"]) == host(r["WEBADDR"]) for s in profile["sources"])]
        if len(matches) != 1:
            unmatched.append({"profileId": profile["profileId"], "reason": "Exact institution name and official website host did not identify one IPEDS institution."})
            continue
        row = matches[0]
        source_ids = []
        for source in profile["sources"]:
            copied = dict(source)
            copied["reviewBasis"] = "Previously reviewed official source; original source review date retained."
            sources[source["id"]] = copied
            source_ids.append(source["id"])
        codes = [code for code in AGENCIES if re.search(r"\b" + re.escape(code) + r"\b", profile["accreditor"])]
        records.append({
            "unitId": int(row["UNITID"]), "institutionName": row["INSTNM"],
            "regionalInstitutionalAccreditation": {
                "status": "source-reviewed-institutional", "agencies": [
                    {"code": code, "name": AGENCIES[code], "status": "source-reviewed-institutional", "sourceIds": source_ids}
                    for code in codes],
                "sourceIds": source_ids, "matchBasis": "exact-institution-name-and-official-website-host",
                "identityEvidence": {"unitId": row["UNITID"], "opeId": row["OPEID"], "officialHost": host(row["WEBADDR"]), "city": row["CITY"], "state": row["STABBR"]},
                "scope": profile["scope"],
                "checkedOn": max(s["checkedOn"] for s in profile["sources"]),
                "reviewBasis": "Prior official profile review retained; not a fresh DAPIP verification.",
            },
        })
    return records, list(sources.values()), unmatched


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--hd", type=Path, default=ROOT / "content/rankings/national/sources/HD2025.zip")
    parser.add_argument("--dapip", type=Path, help="Retained official DAPIPData.zip. Never fetched by this importer.")
    parser.add_argument("--as-of", default="2026-11-30")
    args = parser.parse_args()
    hd_rows = read_hd(args.hd)
    evidence_path = OUT / "profile-evidence.json"
    evidence = json.loads(evidence_path.read_text())
    records, sources, unmatched = profile_fallback(hd_rows, evidence)
    fingerprints = {str(args.hd.relative_to(ROOT)): digest(args.hd), str(evidence_path.relative_to(ROOT)): digest(evidence_path)}
    dapip_summary = {}
    if args.dapip:
        locations = zip_csv(args.dapip, "InstitutionCampus.csv")
        relationships = zip_csv(args.dapip, "AccreditationRecords.csv")
        actions = zip_csv(args.dapip, "AccreditationActions.csv")
        official_records, dapip_summary = parse_dapip(hd_rows, locations, relationships, actions, args.as_of)
        mapped = {r["unitId"] for r in official_records}
        records = official_records + [r for r in records if r["unitId"] not in mapped]
        source = {"id": DAPIP_SOURCE_ID, "url": "https://ope.ed.gov/dapip/#/download-data-files", "title": "U.S. Department of Education DAPIP public accreditation CSV export", "kind": "official", "checkedOn": args.as_of, "downloadUrl": DAPIP_URL, "requestMethod": "POST", "requestBody": DAPIP_REQUEST, "sha256": digest(args.dapip), "retrieval": "Root downloaded the public official CSV ZIP; HTTP 200.", "scope": "Reported institutional/location accreditation relationships, not a government endorsement or a program/licensure approval."}
        sources = [source] + sources
        manifest = {"schemaVersion": 1, "downloadedOn": args.as_of, "source": source, "bytes": args.dapip.stat().st_size, "requestBodySha256": hashlib.sha256(json.dumps(DAPIP_REQUEST, separators=(",", ":")).encode()).hexdigest(), "members": {}, "sourceRows": {"InstitutionCampus.csv": len(locations), "AccreditationRecords.csv": len(relationships), "AccreditationActions.csv": len(actions)}, "parser": "scripts/import-rankings-accreditation.py", "privacy": "Canonical output omits administrator names, emails, telephone numbers and narrative action justifications.", "rawRetention": "Raw ZIP is an ignored local audit input and is not required for application or CI builds."}
        with zipfile.ZipFile(args.dapip) as archive:
            for name in archive.namelist():
                raw = archive.read(name)
                manifest["members"][name] = {"bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()}
        (OUT / "source-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
        fingerprints["official-dapip-public-export"] = digest(args.dapip)
    elif (OUT / "accreditation.json").exists() and json.loads((OUT / "accreditation.json").read_text()).get("summary", {}).get("dapipRecords", 0):
        raise SystemExit("Canonical DAPIP data already exists. Pass --dapip with the retained official ZIP to refresh; refusing to replace national coverage with profile fallback.")
    output = {
        "schemaVersion": 1, "generatedOn": args.as_of,
        "scope": "Institutional accreditation facts only. The requested regional scope means ACCJC, HLC, MSCHE, NECHE, NWCCU, SACSCOC or WSCUC; this is an agency filter, not an institutional quality or prestige score.",
        "limitations": ["IPEDS listing and degree-granting status do not prove accreditation.", "An absent record is not a determination that an institution is unaccredited.", "No accreditation is inferred from a parent institution, campus brand, or website similarity.", "Program accreditation and professional licensure eligibility must be verified for the exact program."],
        "summary": {"records": len(records), "dapipRecords": dapip_summary.get("mappedInstitutions", 0), "priorProfileRecords": len(records) - dapip_summary.get("mappedInstitutions", 0), "coverage": "national-official-dapip-exact-identifiers" if args.dapip else "previously-reviewed-profiles-only", **dapip_summary},
        "agencyScope": [{"code": code, "name": name, "recognitionSourceUrl": AGENCY_SOURCE_URL} for code, name in AGENCIES.items()],
        "sources": sorted(sources, key=lambda s: s["id"]),
        "inputFingerprints": fingerprints,
        "records": sorted(records, key=lambda row: row["unitId"]), "unmatchedProfileEvidence": unmatched,
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "accreditation.json").write_text(json.dumps(output, indent=2, ensure_ascii=False) + "\n")
    print(json.dumps(output["summary"]))


if __name__ == "__main__":
    main()
