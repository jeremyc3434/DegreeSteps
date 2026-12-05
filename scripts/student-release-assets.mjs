/** Critical student-facing assets: both hosted checks require exact release bytes, never optional discovery. */
export const STUDENT_RELEASE_ASSETS=Object.freeze([
 '/blog/90-credit-bachelors-programs-nationwide/',
 '/rankings/',
 '/rankings/campus/',
 '/rankings/military/',
 '/rankings/methodology/',
 '/data/college-rankings.json',
 '/data/school-insights.json',
 '/rankings.js',
 '/rankings-engine.js',
 '/rankings.css',
 '/reputation.js',
 '/data/school-reputation.json',
 '/transfer/',
 '/transfer/sophia/soph-0015-english-composition-i/',
 '/plan.html',
 '/plan-design.css',
 '/public-design.css',
 '/my-courses.js',
 '/my-courses.css',
 '/course-library-engine.js'
].map(route=>Object.freeze([route,route.slice(1)+(route.endsWith('/')?'index.html':'')])));
