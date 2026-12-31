# Splitly Production Readiness & Full-Stack Audit Report

**Audit Date:** 2026-12-31
**Scope:** Full-stack discovery, ghost-feature detection, API/security/financial/AI/performance audits against an isolated local MongoDB database (`splitly_audit_test`, port `27099`, cleaned up after testing).

## Executive Summary

| Metric | Value |
| --- | --- |
| Live API / Security / Financial / AI Checks | **25 / 25 PASS** (4 previously FAIL, now fixed) |
| Backend Unit & Regression Tests (`npm test`) | **57 / 57 PASS** (`55` existing + `2` new regression tests) |
| Frontend Production Build (`vite build`) | **PASS** (initial JS reduced from **898.12 kB** to **273.48 kB**, **-69.5%**) |
| Live Gemini API Evaluation | **PASS** (`gemini-3.5-flash-lite` verified for both Insights and Expense Parsing) |
| Browser E2E (Playwright) | **NOT TESTED** (`playwright` not installed in environment) |
| External Load Tool (`k6` / `artillery`) | **NOT TESTED** (not installed; Node concurrent load test executed instead) |

---

## Detailed Findings & Fixes Applied

| ID | Category | Severity | Original Defect | Fix Applied | Status |
| --- | --- | --- | --- | --- | --- |
| `AI-MODEL-01` | AI | Critical | `gemini-2.5-flash` returned HTTP `404 NOT_FOUND` for new users; both Gemini services silently swallowed error details. | Updated model to `gemini-3.5-flash-lite` in `backend/.env`, `backend/.env.example`, `geminiInsightsService.js`, `geminiExpenseParser.js`; added safe error logging (status + truncated message, never API key). | **PASS** |
| `SEC-HDR-01` | Security | High | `X-Powered-By: Express` exposed; missing `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Resource-Policy`. | Disabled `x-powered-by`, added lightweight security-headers middleware, set explicit `100kb` JSON/urlencoded limits in `backend/app.js`. | **PASS** |
| `SEC-RL-LOGIN` | Security | High | Auth endpoints (`/register`, `/login`, `/forgot-password`, `/reset-password`) had zero rate limiting; `/api/analytics/spending-insights` lacked AI rate limiting; `aiRateLimit.js` `Map` grew unboundedly. | Refactored `backend/middleware/aiRateLimit.js` with `createRateLimiter` (stale-bucket pruning + `Retry-After`), applied `authRateLimiter` (20 req/15m per IP+path) in `backend/routes/authRoutes.js`, applied `aiRateLimiter` in `backend/routes/analyticsRoutes.js`. | **PASS** |
| `FIN-REM-UNSETTLED` | Financial Integrity | High | `DELETE /api/groups/:id/members/:userId` allowed removing a member with an unsettled balance (`-36668` paise / `-₹366.68`), creating an orphaned debtor. | Added balance check in `backend/controllers/groupController.js` returning `409 Conflict` if target member's net balance is non-zero. | **PASS** |
| `API-DATE-01` | API Validation | Medium | Impossible calendar dates like `2026-02-31` silently rolled over to March in `analyticsController.js` and `expenseController.js`. | Added strict calendar-date validation (`parseStrictDate` / `parseStrictFilterDate`) returning `400 Bad Request`. | **PASS** |
| `DB-TXN-DEL` | Database Integrity | Medium | `deleteGroup` deleted expenses, settlements, and group sequentially without transaction support. | Wrapped `deleteGroup` in `runWithOptionalTransaction` in `backend/controllers/groupController.js`. | **PASS** |
| `API-OID-STRICT` | Defense in Depth | Medium | `isValidObjectId` relied solely on `mongoose.Types.ObjectId.isValid`, which accepts arbitrary 12-char non-hex strings. | Added strict `/^[0-9a-fA-F]{24}$/` check in `backend/validators/groupValidators.js`. | **PASS** |
| `FE-NAV-404` | Ghost Route / UX | Medium | Unknown routes silently redirected to `/`; `/profile` had zero links anywhere in the app. | Added pastel `frontend/src/pages/NotFoundPage.jsx` wired to `path="*"` in `App.jsx`; linked user name in `DashboardLayout.jsx` (sidebar + mobile header) to `/profile`. | **PASS** |
| `FE-PERF-BUNDLE` | Performance | Medium | Single monolithic JS bundle of `898.12 kB` (`gzip: 253.88 kB`) triggering Vite >500 kB warning. | Added route-level `React.lazy` + `Suspense` code splitting in `frontend/src/App.jsx`. Initial bundle dropped to `273.48 kB` (`gzip: 87.76 kB`). | **PASS** |
| `MONGOOSE-DEP-01` | Code Health | Low | `findOneAndUpdate` in `budgetController.js` used deprecated `new: true`. | Updated to `returnDocument: 'after'`. | **PASS** |

---

## Remaining Known Limitations & Recommendations

1. **Dead / Unused Frontend Code (Low, left untouched to avoid risky deletions without approval):**
   - Unused components: `BalanceCard.jsx`, `GroupsSection.jsx`, `QuickActions.jsx`, `RecentActivitySection.jsx` (and transitively `GroupCard.jsx`, `ActivityItem.jsx` which still use `USD` `formatCurrency`).
   - Unused CSS: `.mock-*` rules in `frontend/src/styles/dashboard.css` (lines ~975–1347).
   - Unused service exports: `fetchGroupSettlements`, `getOAuthProviders`, `getHealth`, `fetchBudgets`, `deleteBudget`, `fetchExpenseById`.
2. **Password Reset Flow (Honest Stub):** `POST /api/auth/forgot-password` correctly returns `501` instead of faking email delivery. Configure an email provider (e.g., Resend/SES/SMTP) to enable token generation and emailing.
3. **Browser UX & Accessibility:**
   - Replace `window.confirm(...)` in `DashboardPage.jsx`, `GroupDetailsPage.jsx`, `ExpensesPage.jsx`, and `GroupBalancesPanel.jsx` with a styled in-app confirmation modal.
   - `DashboardPage.jsx` fires N+1 `GET /api/settlements/:groupId/balances` calls (one per group). Add a batched endpoint when scaling to many groups.
   - `SmartAssistantPage` (`/assistant`) and `SpendingInsightsPage` (`/insights`) are reachable via buttons inside `ExpensesPage` and `AnalyticsPage`, though not yet top-level sidebar links.
4. **API Key Rotation:** Your `GEMINI_API_KEY` had previously been pasted into the uncommitted `backend/.env.example`. It has been replaced with a placeholder there and kept only in gitignored `backend/.env`, but rotate it in Google AI Studio if the repo is ever shared.
5. **Distributed Rate Limiting:** Current `aiRateLimit.js` is in-memory per process; move to Redis/Mongo TTL store before deploying multiple backend replicas.
6. **CSP Header & Browser E2E:** Add a tuned `Content-Security-Policy` header and Playwright E2E + responsive checks (320px–1440px) in CI before production launch.

---

## Performance Benchmarks (Node Concurrent Load Test on `/api/analytics`)

Measured against local Express + isolated MongoDB (`splitly_audit_test`):

| Concurrency | Requests | Avg Latency | P95 | P99 | RPS | Error Rate |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 50 | 31.83 ms | 46.43 ms | 49.66 ms | 302.7 | 0% |
| 50 | 150 | 103.15 ms | 312.39 ms | 330.33 ms | 431.5 | 0% |
| 100 | 200 | 164.39 ms | 354.23 ms | 370.01 ms | 507.6 | 0% |

### Frontend Bundle Before vs After
- **Before:** `dist/assets/index-CMdUBPW-.js` = **898.12 kB** (`gzip: 253.88 kB`) — Vite warning emitted.
- **After:** Initial `dist/assets/index-Wj83xwTa.js` = **273.48 kB** (`gzip: 87.76 kB`) — **-69.5% raw / -65.4% gzip**. Recharts chunk (`482.03 kB`) loads lazily on `/analytics` and `/insights`.
