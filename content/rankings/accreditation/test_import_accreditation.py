"""Offline accreditation identity and status regression checks.

Run: python content/rankings/accreditation/test_import_accreditation.py
Synthetic public-schema fixtures avoid retaining the export's staff contacts.
"""
import importlib.util
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[3]
SPEC = importlib.util.spec_from_file_location("accreditation_importer", ROOT / "scripts/import-rankings-accreditation.py")
IMPORTER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(IMPORTER)


def hd(unit="111111", name="Example University", ope="00111100"):
    return {"UNITID": unit, "INSTNM": name, "OPEID": ope, "WEBADDR": "www.example.edu", "CITY": "Town", "STABBR": "VA"}


def location(dapip="900001", unit="111111", ope="00111100", parent="-", kind="Institution"):
    return {"DapipId": dapip, "IpedsUnitIds": unit, "OpeId": ope, "LocationName": "Example University", "ParentDapipId": parent, "ParentName": "Example Parent" if parent != "-" else "-", "LocationType": kind}


def relationship(dapip="900001", status="Accredited", end="", program="1", name="Institutional Accreditation", agency="4", sequential="1"):
    return {"DapipId": dapip, "AgencyId": agency, "AgencyName": "Higher Learning Commission", "ProgramId": program, "ProgramName": name, "SequentialId": sequential, "InitialDateFlag": "Actual", "AccreditationDate": "1/1/2000 12:00:00 AM", "AccreditationStatus": status, "ReviewDate": "01/01/2020", "AccreditationEndDate": end, "EndingActionId": ""}


def action(description, when, dapip="900001", sequential="1"):
    return {"DapipId": dapip, "AgencyId": "4", "ProgramId": "1", "SequentialId": sequential, "ActionDescription": description, "ActionDate": when, "EndDate": ""}


class IdentityAndStatusTests(unittest.TestCase):
    def parse(self, locations=None, relationships=None, actions=None, institutions=None):
        return IMPORTER.parse_dapip(institutions or [hd()], locations or [location()], relationships or [relationship()], actions or [], "2026-11-30")[0]

    def test_direct_unitid_preserves_separate_branch_scope(self):
        result = self.parse(locations=[location(parent="800001", kind="Additional Location")])
        value = result[0]["regionalInstitutionalAccreditation"]
        self.assertEqual(value["status"], "reported-active")
        self.assertEqual(value["agencies"][0]["locationType"], "Additional Location")
        self.assertEqual(value["agencies"][0]["url"], "https://ope.ed.gov/dapip/#/institution-profile/800001/900001")

    def test_parent_and_shared_name_never_supply_missing_branch_relationship(self):
        result = self.parse(locations=[location(dapip="800001", unit="", ope=""), location(parent="800001", kind="Additional Location")], relationships=[relationship(dapip="800001")])
        self.assertEqual(result, [])

    def test_full_unique_opeid_only_when_no_explicit_unitid(self):
        self.assertEqual(self.parse(locations=[location(unit="")])[0]["regionalInstitutionalAccreditation"]["matchBasis"], "exact-eight-digit-opeid")
        self.assertEqual(self.parse(locations=[location(unit="", ope="001111")]), [])
        self.assertEqual(self.parse(locations=[location(unit="999999")]), [])
        self.assertEqual(self.parse(locations=[location(unit="bad unit")]), [])
        self.assertEqual(self.parse(locations=[location(unit="")], institutions=[hd(), hd("222222")]), [])

    def test_multiple_explicit_units_are_source_assertions_without_parent_expansion(self):
        result = self.parse(locations=[location(unit="111111, 222222")], institutions=[hd(), hd("222222", "Second institution", "00222200"), hd("333333", "Third institution", "00333300")])
        self.assertEqual([r["unitId"] for r in result], [111111, 222222])
        self.assertTrue(result[1]["regionalInstitutionalAccreditation"]["agencies"][0]["identityWarnings"])

    def test_preaccreditation_ended_and_program_only_records_do_not_qualify(self):
        for row in [relationship(status="Preaccredited"), relationship(end="11/30/2026 12:00:00 AM"), relationship(status="Denied Accreditation")]:
            with self.subTest(row=row):
                self.assertNotEqual(self.parse(relationships=[row])[0]["regionalInstitutionalAccreditation"]["status"], "reported-active")
        self.assertEqual(self.parse(relationships=[relationship(program="23", name="Dietetics")]), [])
        self.assertEqual(self.parse(relationships=[relationship(agency="27")]), [])

    def test_past_review_is_not_an_expiration(self):
        self.assertEqual(self.parse()[0]["regionalInstitutionalAccreditation"]["status"], "reported-active")

    def test_later_closure_conflict_is_excluded_and_actions_join_exact_sequence(self):
        closed = action("Institution Closed", "1/1/2025 12:00:00 AM")
        result = self.parse(actions=[closed])
        self.assertEqual(result[0]["regionalInstitutionalAccreditation"]["status"], "reported-record-conflict")
        self.assertEqual(self.parse(actions=[dict(closed, SequentialId="2")])[0]["regionalInstitutionalAccreditation"]["status"], "reported-active")
        self.assertEqual(self.parse(actions=[closed, action("Renewal of Accreditation", "1/1/2026 12:00:00 AM")])[0]["regionalInstitutionalAccreditation"]["status"], "reported-active")

    def test_canonical_identity_dates_sources_and_privacy(self):
        data = json.loads((ROOT / "content/rankings/accreditation/accreditation.json").read_text())
        records = {r["unitId"]: r for r in data["records"]}
        self.assertEqual(data["summary"]["reportedActiveInstitutions"], 3003)
        self.assertEqual(len(records), len(data["records"]))
        self.assertIn("usdoe-dapip-2026-11-30", {s["id"] for s in data["sources"]})
        for unit, code, dapip in [(262086, "WSCUC", "216825"), (449339, "HLC", "182962"), (433387, "NWCCU", "165820")]:
            fact = records[unit]["regionalInstitutionalAccreditation"]
            self.assertEqual(fact["status"], "reported-active")
            self.assertTrue(any(a["code"] == code and a["dapipId"] == dapip and a["status"] == "reported-active" for a in fact["agencies"]))
        # UMass Global must not inherit Amherst's or an unrelated brand's identity.
        self.assertEqual(records[262086]["institutionName"], "University of Massachusetts Global")
        self.assertEqual(records[449339]["institutionName"], "American Public University System")
        umpi = records[161341]["regionalInstitutionalAccreditation"]
        self.assertTrue(any(a["dapipId"] == "255615006" and a["locationType"] == "Additional Location" and a["matchBasis"] == "exact-ipeds-unitid" for a in umpi["agencies"]))
        serialized = json.dumps(data)
        for private_field in ("AdminName", "AdminEmail", "GeneralPhone", "JustificationOther"):
            self.assertNotIn(private_field, serialized)


if __name__ == "__main__":
    unittest.main()
