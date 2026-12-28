# Splitly

A full-stack group expense splitting and settlement application built with the **MERN stack** (MongoDB, Express.js, React.js, Node.js). Splitly stores all monetary amounts in **integer paise** to guarantee exact calculations with zero floating-point drift.

---

## Features

- **Authentication & User Accounts**: Register, login, protected routes, JWT bearer authentication, and password hashing with `bcrypt`.
- **Groups Management**: Create, edit, and delete groups with custom pastel themes and mascot illustrations; add/remove members by email; owner-only edit/delete controls; cascading cleanup of expenses and settlements on group deletion.
- **Expense Management**: Add, view, filter (by group, category, payer, and date), edit, and delete shared expenses. Tracks payer, participants, split method, category, date, and optional notes. Automatically updates group activity (`updatedAt`).
- **Expense Splitting Engine** (`backend/utils/splitCalculator.js`):
  - **Equal**: Even split with deterministic 1-paise remainder distribution (e.g., ₹1,000 ÷ 3 → `₹333.34`, `₹333.33`, `₹333.33`).
  - **Unequal**: Exact integer-paise amount per participant.
  - **Percentage**: String-parsed integer **basis points** (`100% = 10,000 bps`) with `BigInt` math and deterministic Largest Remainder Method distribution (supports up to 2 decimal places, e.g., `33.33%`, `33.33%`, `33.34%`).
  - **Custom**: Custom participant subsets with exact shares summing to the expense total.
  - Enforces strict invariants: positive integer totals, no negative shares, no duplicate participants, exact sum matching, and valid group membership.
- **Settlement Engine** (`backend/utils/settlementCalculator.js`):
  - Calculates each member's total paid, total share, settlements sent/received, and net balance from authoritative MongoDB records (`sum(netBalance) === 0`).
  - Identifies creditors and debtors and minimizes transactions using deterministic greedy matching.
  - Records settlements inside a MongoDB transaction (when running on a replica set/Atlas, with automatic standalone fallback).
  - Prevents over-settlement, self-settlement, third-party spoofing (only payer, receiver, or group owner can record), and duplicate submissions (`idempotencyKey` + 10-second duplicate window).
  - Maintains full settlement history per group.
- **Pastel Dashboard UI**: Clean rounded pastel interface with greeting banner, live balance summary (**You owe**, **You are owed**, **Net balance**), group overview with live status, interactive onboarding checklist / recent activity, and responsive desktop sidebar + mobile bottom navigation.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Backend** | Node.js (>= 18), Express 5, MongoDB, Mongoose 9, JWT, bcrypt, CORS, dotenv |
| **Frontend** | React 19, Vite 8, React Router 7, Lucide React, CSS |
| **Testing** | Node.js built-in test runner (`node:test` + `node:assert/strict`) |

---

## Project Structure

```text
SPLIT-IT/
├── backend/
│   ├── config/          # MongoDB connection (db.js)
│   ├── controllers/     # auth, group, expense, settlement, health controllers
│   ├── middleware/      # JWT auth & error handling middleware
│   ├── models/          # User, Group, Expense, Settlement Mongoose schemas
│   ├── routes/          # Express route definitions
│   ├── tests/           # Unit tests for split & settlement engines
│   ├── utils/           # AppError, response, token, dbTransaction, splitCalculator, settlementCalculator
│   ├── validators/      # Input validation helpers
│   ├── app.js
│   └── server.js
└── frontend/
    └── src/
        ├── components/  # Reusable UI, dashboard, groups, and expense/settlement components
        ├── context/     # AuthContext
        ├── hooks/       # useAuth
        ├── layouts/     # AuthLayout, DashboardLayout, FramedAuthLayout
        ├── pages/       # Welcome, Auth, Dashboard, Groups, GroupDetails, Expenses, Analytics, Profile
        ├── services/    # API client and auth/group/expense/settlement services
        ├── styles/      # global.css, auth.css, dashboard.css, groups.css, expenses.css
        └── utils/       # formatters (INR paise helpers, dates) & validators
```

---

## Environment Setup

Copy the example environment files and configure your values:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Key backend variables:
- `PORT` — API server port (default `5001`)
- `MONGODB_URI` — MongoDB connection string (local or Atlas)
- `JWT_SECRET` — Secret key for signing JWT tokens
- `CLIENT_URL` — Allowed frontend origin(s) for CORS (default `http://localhost:5173`)

Key frontend variables:
- `VITE_API_BASE_URL` — Backend API base URL (defaults to `/api` via Vite proxy)

---

## Running Locally

### 1. Backend

```bash
cd backend
npm install
npm run dev
```

Health check: `GET http://localhost:5001/api/health`

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

App: `http://localhost:5173`
