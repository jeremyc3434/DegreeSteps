# Social Growth Engine

Private owner-console tools for scheduling, publishing and measuring DegreeSteps posts on X, Instagram, TikTok and LinkedIn. No third-party scheduler is required.

## Database

Apply `drizzle/0035_social_growth.sql` on **staging before production**. Runtime requests never create or alter tables.

Tables: `social_accounts`, `social_posts`, `social_post_metrics`, `social_utm_events`.

The operator snapshot registry now describes **81 application tables**.

## Owner access

The Social tab lives at `/owner.html#marketing/social`. Every `/api/owner/social/**` route uses the existing pinned owner check. Anonymous callers receive 401; other signed-in accounts receive 403.

Public visitors may only `POST /api/social/attribution` with same-origin `X-Social-Request: 1`. That endpoint stores a hashed session token and UTM fields. It never returns queue, credential or owner data.

## Worker secrets

Set these as Worker secrets. Do not put values in source, chat or the owner UI.

| Platform | Secrets |
| --- | --- |
| X | `SOCIAL_X_API_KEY`, `SOCIAL_X_API_SECRET`, `SOCIAL_X_ACCESS_TOKEN`, `SOCIAL_X_ACCESS_TOKEN_SECRET` for OAuth 1.0a, or `SOCIAL_X_USER_TOKEN` / `SOCIAL_X_BEARER_TOKEN` for OAuth 2.0 |
| LinkedIn | `SOCIAL_LINKEDIN_ACCESS_TOKEN`, `SOCIAL_LINKEDIN_ORG_URN` |
| Instagram | `SOCIAL_IG_ACCESS_TOKEN`, `SOCIAL_IG_USER_ID` |
| TikTok | `SOCIAL_TIKTOK_ACCESS_TOKEN`. Optional `SOCIAL_TIKTOK_POST_MODE=direct` after TikTok approves direct post. Default is inbox/draft mode. |

If a platform secret is missing, publish and metric sync fail with `Platform credentials not configured in Worker secrets`. The Worker stays up.

## Cron

The existing `*/2 * * * *` Worker cron runs due `scheduled` posts (`scheduled_for <= now`). Owners can also `POST /api/owner/social/run-due`.

## Attribution

Tracked URLs use `https://degreesteps.com{path}?utm_source={platform}&utm_medium=social&utm_campaign={pillar}&utm_content={post_id}`.

`dist/social-utm.js` stores the landing UTM in `sessionStorage` and a 7-day `localStorage` window, then records visit, plan view, email capture, signup, plan save and Course Help start.
