# InsightFlow — Angular & Express Analytics Platform

InsightFlow is a full-stack data analytics and business intelligence platform built with **Angular 22**, **Angular Material**, **Tailwind CSS v4**, **Apache ECharts**, **Three.js**, **Express + PostgreSQL (Drizzle ORM)**, **Firebase Authentication**, and **Google Gemini AI**.

---

## Updated Project Structure

```text
insightflow/
├── angular.json                         # Angular CLI workspace & build configuration
├── proxy.conf.json                      # Angular dev proxy (/api -> http://localhost:3000)
├── package.json                         # Angular frontend + Express backend dependencies & scripts
├── tsconfig.json                        # Shared workspace TypeScript compiler options
├── tsconfig.app.json                    # Angular application build TypeScript configuration
├── .postcssrc.json                      # Tailwind CSS v4 PostCSS plugin configuration
├── server.ts                            # Express REST API, ML engine, EDA & static SPA server
├── public/                              # Static icons & brand imagery served at root
└── src/
    ├── index.html                       # Angular HTML shell, Material Symbols & Google Fonts
    ├── main.ts                          # Angular bootstrapApplication entry point
    ├── styles.css                       # Tailwind v4 + Angular Material M3 Light/Dark theme tokens
    ├── environments/
    │   ├── environment.ts               # Production environment config
    │   └── environment.development.ts   # Development environment config
    ├── db/                              # Drizzle ORM schema & PostgreSQL client
    ├── lib/                             # Firebase Admin SDK initializer
    ├── server/                          # Server analytics, ML training, auth & Gemini services
    └── app/
        ├── app.component.ts             # Root shell & Material Symbols icon registry
        ├── app.config.ts                # Router, HttpClient + AuthInterceptor, Animations
        ├── app.routes.ts                # Lazy-loaded public, workspace & admin routes
        ├── core/
        │   ├── guards/                  # authGuard, guestGuard, adminGuard
        │   ├── interceptors/            # authInterceptor (in-memory Bearer token & 401 handler)
        │   ├── models/                  # Shared TypeScript domain interfaces
        │   └── services/                # Auth, Theme, WorkspaceState, Dataset, Viz, AI, ML, Dashboard, Report, Admin
        ├── shared/
        │   └── components/              # EChartView, ThreeScatterView, HelpDialog
        ├── layouts/
        │   └── workspace-layout/        # Persistent sidebar, mobile drawer, header & route meta
        └── features/
            ├── landing/                 # Public marketing & architecture overview page
            ├── auth/                    # Login & Registration (Email/Password + Google OAuth)
            ├── overview/                # Workspace KPIs, quality chart & recent AI insights
            ├── datasets/                # CSV/XLSX upload, management & EDA profiling view
            ├── cleaning/                # 11 cleaning operations, dry-run preview & version rollback
            ├── visualizations/          # 10 chart types (ECharts + Three.js 3D scatter) & PNG export
            ├── ai/                      # Grounded AI Insights Engine & Conversational Q&A Assistant
            ├── ml/                      # 6 ML algorithms (Regression, Trees, Forest, K-Means, Anomaly)
            ├── dashboards/              # Multi-board widget builder & PDF export
            ├── reports/                 # PDF dossier & CSV summary generator + archive
            ├── settings/                # Profile management & Light/Dark theme preferences
            └── admin/                   # Admin platform metrics, user management & global config
```

---

## Installation & Running Separately

### 1. Install Dependencies

```bash
npm install
```

Configure environment variables (`DATABASE_URL`, `GEMINI_API_KEY`, `JWT_SECRET`, `FIREBASE_SERVICE_ACCOUNT_JSON` as needed) in `.env`.

### 2. Run the Backend API Server Separately (Port 3000)

Runs the Express API, PostgreSQL integration, EDA/ML engine, and Gemini service in API-only mode:

```bash
API_ONLY=true npm run start:backend
```

*(Or `npm run start:backend` directly when serving compiled `dist/` assets as well.)*

### 3. Run the Angular Frontend Dev Server Separately (Port 4200)

In a second terminal, start the Angular CLI dev server with live API proxying to `http://localhost:3000`:

```bash
npm run start:frontend
```

Then open **http://localhost:4200** in your browser.

---

## Combined Production Build & Start

To build the Angular application into `dist/` and serve both frontend and backend from a single Express process on port `3000`:

```bash
npm run build
npm start
```
