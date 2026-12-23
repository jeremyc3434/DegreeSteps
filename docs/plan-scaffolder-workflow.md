# Degree Plan Scaffolder & School Transfer Maps Workflow

Reusable school-level transfer maps (`content/transfer-maps/`) let authors inspect a school's verified General Education block, residency/transfer caps, tuition metadata, and partner equivalencies in seconds, scaffold new `pathway-kit-program` JSON files with explicit `TODO_VERIFY` markers, and validate plans in under 2 seconds before running the full site build.

## 3-Command Workflow

### 1. Inspect a school's verified transfer map
```bash
node scripts/scaffold-degree-plan.mjs --list-schools
node scripts/scaffold-degree-plan.mjs --inspect-school snhu --level bachelor --provider Sophia
```

### 2. Scaffold a single plan (or an 8–12 plan batch)
Single plan (dry-run first, then omit `--dry-run` to write):
```bash
node scripts/scaffold-degree-plan.mjs \
  --school snhu \
  --degree "Bachelor of Science in Finance" \
  --slug bs-finance \
  --level bachelor \
  --major-credits 36 \
  --dry-run
```

Batch mode from a JSON spec (`{ "school": "umgc", "plans": [{ "degree": "...", "slug": "...", "majorCredits": 33 }] }`):
```bash
node scripts/scaffold-degree-plan.mjs --from-json /tmp/umgc-batch.json --dry-run
```

### 3. Validate fast before running the full build
Validate a draft while replacing `TODO_VERIFY` placeholders:
```bash
node scripts/validate-degree-plan.mjs content/pathway-kits/snhu/programs/bs-finance.json --allow-draft
```

Strict publish-ready validation (fails if any `TODO_VERIFY`, draft status, credit-math error, duplicate course, cycle, or invalid URL remains):
```bash
node scripts/validate-degree-plan.mjs content/pathway-kits/snhu/programs/bs-finance.json
node scripts/validate-degree-plan.mjs --all-published
```

## Refreshing School Transfer Maps

After publishing a new batch of verified plans, regenerate the deterministic transfer maps and verify zero drift:
```bash
node scripts/build-school-transfer-maps.mjs
node scripts/build-school-transfer-maps.mjs --check
```
