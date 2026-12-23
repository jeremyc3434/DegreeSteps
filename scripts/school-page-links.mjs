// Maps college ids and names to their /schools/<slug>/ page. Used by the rankings pages (links) and the Worker
// (301 target for legacy /school.html?school=<id or name> views). Exact normalized name matches only, plus
// reviewed IPEDS unit names whose school page uses the public brand name; anything ambiguous falls back to /schools/.
export const schoolKey = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// Reviewed 2026-12-09: IPEDS unit name differs from the school page name.
export const reviewedSchoolPageNames = Object.freeze({
  'ipeds-126827': 'Colorado Technical University',
  'ipeds-219204': 'National American University',
  'ipeds-445027': 'American InterContinental University'
});

const SCHOOL_PATH = /^\/schools\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/;
const collegeNames = college => [college.id, college.name, college.displayName, college.ipedsName, college.shortName, ...(Array.isArray(college.aliases) ? college.aliases : [])];

export function buildSchoolPageIndex({pages = [], colleges = []}) {
  const byName = new Map(), clash = new Set();
  for (const {name, path} of pages) {
    const key = schoolKey(name);
    if (!key || !SCHOOL_PATH.test(path)) continue;
    if (byName.has(key) && byName.get(key) !== path) clash.add(key); else byName.set(key, path);
  }
  for (const key of clash) byName.delete(key);
  const ids = {}, keys = new Map(), dropped = new Set();
  const addKey = (key, path) => { if (!key || dropped.has(key)) return; if (keys.has(key) && keys.get(key) !== path) { keys.delete(key); dropped.add(key); } else keys.set(key, path); };
  for (const [key, path] of byName) addKey(key, path);
  for (const college of colleges) {
    if (!college || !college.id) continue;
    const reviewed = reviewedSchoolPageNames[college.id];
    const paths = new Set((reviewed ? [reviewed] : collegeNames(college)).map(schoolKey).filter(key => byName.has(key)).map(key => byName.get(key)));
    if (paths.size !== 1) continue;
    const [path] = paths;
    if (ids[college.id] && ids[college.id] !== path) { delete ids[college.id]; continue; }
    ids[college.id] = path;
    for (const name of collegeNames(college)) addKey(schoolKey(name), path);
  }
  return {ids: Object.fromEntries(Object.entries(ids).sort(([a], [b]) => a.localeCompare(b))), keys: Object.fromEntries([...keys].sort(([a], [b]) => a.localeCompare(b)))};
}

export function schoolPageFor(index, value) {
  const path = index && index.keys && Object.prototype.hasOwnProperty.call(index.keys, schoolKey(value)) ? index.keys[schoolKey(value)] : null;
  return typeof path === 'string' && SCHOOL_PATH.test(path) ? path : null;
}

const schoolSlug = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Canonical destination for a legacy /school.html URL. Unmatched queries go to the schools hub. */
export function legacySchoolRedirect(index, searchParams) {
  const values = ['school', 'slug', 'id'].map(key => searchParams && typeof searchParams.get === 'function' ? searchParams.get(key) : null).filter(value => typeof value === 'string' && value.trim());
  const known = new Set(index && index.keys ? Object.values(index.keys) : []);
  for (const value of values) {
    const direct = schoolPageFor(index, value);
    if (direct) return direct;
    const slug = schoolSlug(value);
    if (!slug) continue;
    const path = '/schools/' + slug + '/';
    if (known.has(path) && SCHOOL_PATH.test(path)) return path;
    const bySlug = schoolPageFor(index, slug);
    if (bySlug) return bySlug;
  }
  return '/schools/';
}
