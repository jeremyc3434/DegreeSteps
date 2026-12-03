/** The one source-freshness window. A source or review is overdue only when it is at least this many days older than the as-of date (the newest review date in the registry). Policy: 90 days, owner decision 2026-12-03 (was 30). */
export const SOURCE_FRESHNESS_DAYS=90;
export const SOURCE_FRESHNESS_MS=SOURCE_FRESHNESS_DAYS*86400000;
