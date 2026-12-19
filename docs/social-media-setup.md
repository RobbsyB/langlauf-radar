# Langlauf-Radar social media setup and weekly drafts

## Account setup (Robert completes identity and verification)

1. Use a dedicated project email, preferably on `langlauf-radar.de`, and retain recovery access for the project.
2. Create a **public Facebook Page** named **Langlauf-Radar**. Do not create a personal profile for the project. Use the existing logo and link to `https://langlauf-radar.de`.
3. Add the legal notice at `https://langlauf-radar.de/rechtliches.html` wherever Meta provides a legal/imprint field. German legal requirements depend on the operator and account use; confirm the responsible operator details are complete.
4. Create or convert the Instagram presence to a professional **Business** account. Prefer the same handle across services (check availability; `langlauf.radar` is a candidate, not an availability claim). Link it to the Facebook Page in Meta Business Suite.
5. Create a public WhatsApp Channel named **Langlauf-Radar**, with the same logo, website, and short description.
6. Turn on two-factor authentication for every administrator. Use Meta's business access controls and give project access only to trusted administrators.
7. Share only the public Page URL, Instagram handle/URL, and WhatsApp Channel URL for the final configuration. Never send passwords, verification codes, app secrets, or access tokens in chat.

## Weekly editorial workflow

- Proposed cadence confirmed by Robert: Thursday 18:00 Europe/Berlin; rotate through the six regions in order.
- Current workflow deliberately generates review artifacts only. GitHub Actions scheduled cron uses UTC and cannot follow Berlin daylight saving time exactly: current draft schedule is 16:00 UTC (18:00 CEST, 17:00 CET). Set a DST-aware scheduler or maintain seasonal cron entries before relying on the exact local time.
- `node scripts/generate-social-draft.js --region ostbayern` produces `draft.md` and `region-map.svg` in `social-drafts/`. Workflow_dispatch and the weekly workflow upload these as an artifact; no social API calls are made.
- The status labels and details are copied from committed `data.json` without interpretation. Timestamp is `data.json.lastUpdated`; the generator timestamp is separately shown as creation time. Map markers show resort locations from the corresponding committed GeoJSON region.
- Review the artifact, compare it with the live site, and explicitly approve the specific text/image and target accounts before posting. The WhatsApp Channel draft is manual copy/paste. No supported public Channel publishing API has been verified for this project yet; keep WhatsApp publishing manual pending confirmation from current official WhatsApp documentation.

## Meta API readiness

Before enabling any Facebook or Instagram publishing, verify current requirements in the official Meta docs: [Instagram API content publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing/) and [Pages API](https://developers.facebook.com/docs/pages-api/). Requirements and permissions can change. Typically publishing needs a professional Instagram account, a linked Page, an app with the required permissions, and a user access token with appropriate Page and Instagram scopes. Use a user-provided token only as a GitHub Actions repository secret after the app/account setup is complete; never put credentials in the repository or artifacts.

This repository currently has no publishing action or secrets configured. Do not add a publishing step until the official requirements are verified, the accounts and app are ready, and Robert approves the per-post review and target-account procedure. Keep the final publish action behind a protected GitHub Environment with required human approval; scheduled runs should only generate drafts.

## Review questions for final setup

- Confirm whether the proposed rotating regional coverage is still preferred.
- Provide public page/profile/channel URLs after creating and verifying the accounts.
- Confirm exact Thursday posting time with winter/summer time handling.
- Confirm the target Facebook Page and Instagram Business account for each approved post.

