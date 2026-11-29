# China Dashboard

Public dashboard: `https://garyloyc.github.io/china-dashboard/`.

## Data and conventions

- Bloomberg files are offshore CNH Dim Sum issues. The source workbooks use currency code `CNY`; the dashboard labels these amounts as CNH and does not treat them as onshore CNY bonds.
- `public/cnh-issuance.json` contains 2022–2026 issuance totals, monthly totals, coupon statistics, all-year issuer rankings, and a per-year issuer ranking with issue counts and amounts split by tenor. The issuer table defaults to the latest year, supports year selection, issuer search, amount sorting, and pagination.
- Tenor buckets are open on the lower bound and closed on the upper bound: `≤1Y`, `>1–3Y` (includes 3Y), `>3–5Y` (includes 5Y), `>5–7Y` (includes 7Y), `>7–10Y` (includes 10Y), `>10–15Y` (includes 15Y), and `>15Y`; perpetual and undated issues are separate.
- Coupon statistics exclude observations strictly above 15%; exactly 15% remains included. This filter affects coupon statistics only, not issue-size totals, tenor totals, or issuer rankings. The annual coupon view shows simple and amount-weighted averages for issues shorter than 5Y and longer than 10Y, plus the long-minus-short gap in basis points. Exactly 5Y and 10Y are excluded from those averages.
- CMU OmniClear reports the source currency as `CNY`; this public/private-sector Dim Sum book is displayed as CNH. Matured issues drop out. The current outstanding snapshot is refreshed by the Pages workflow from the public CMU source.
- The HKMA historical outstanding series is fetched live. PBOC reverse-repo announcements are saved as a snapshot and refreshed by the Pages workflow.

## Updating Bloomberg issuance data

Place the five `*_cnh_issue.xlsx` workbooks in a local data directory, then run:

```bash
CNH_ISSUE_DATA_DIR=/path/to/workbooks python scripts/build-cnh-issue.py
```

Review `public/cnh-issuance.json`, commit it with the code changes, and push to `main`. The workbook files themselves are not stored in this public repository.

## Build and deployment

- `npm ci` installs dependencies.
- `npx tsc -b` checks types.
- `BASE_PATH=/china-dashboard/ npx vite build` creates the GitHub Pages bundle.
- `.github/workflows/pages.yml` builds and deploys on pushes to `main`; it also refreshes CMU and PBOC source snapshots.
