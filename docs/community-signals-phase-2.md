# Community Signals Phase 2

School ranking and school pages accept a one-tap **Recommend** or **Flag concern** vote. Degree plan and school pages also surface Phase 1 credit-posting counts when students have confirmed that credit posted.

## Votes

- `GET /api/community/school-votes?schoolIds=liberty,wgu` returns real tallies. Empty schools report `up:0`, `down:0`, `total:0`. The page copy stays “Be the first student to rate this school” and never prints a fabricated count.
- `POST /api/community/school-votes` with `{schoolId, vote:"up"|"down"}` stores one vote per browser session and IP hash. Repeating the same vote clears it. Switching sides updates the same row.
- Login is not required. CSRF uses the existing same-origin `X-Community-Request` check.
- Bots, missing User-Agents, HeadlessChrome, curl, and Cloudflare verified bots are ignored and do not write a row.
- Votes never change a ranking score or list order.

## Credit-posting signals

Phase 1 reports stay on transfer-course and planner rows. Plan and school pages fetch `GET /api/community/credit-posts/batch` or `GET /api/community/credit-posts/school` and show “X students confirmed this credit posted” only when the posted count is at least 1. A zero count stays hidden.

## Migration

Apply `drizzle/0036_school_community_votes.sql` on **staging before production**. It adds `school_community_votes` and `school_vote_rate_limits` only. Existing D1 rows are unchanged. Runtime requests never create or alter tables.
