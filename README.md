# ForgeMini

A full-stack web application and 3D workshop for browsing, customizing, and ordering 3D-printed tabletop D&D miniatures (8K SLA resin) directly from binary `.STL` models.

## Features

- **Interactive 3D `.STL` Viewer**: Shared `WebGLRenderer` with content-hashed immutable `.STL` caching, 360° turntable rotation, mesh dimensions (`mm`), estimated resin volume (`cm³`), and studio Day/Night lighting (including procedural candle lighting in Night Forge mode).
- **Miniature Catalog & Filtering**: Sliding category (`Heroes`, `Mages`, `Monsters`) and scale (`28 mm`, `32 mm`, `75 mm`) filters, search, and an inline cart icon/quantity stepper (`− / qty / +`).
- **Anvil 3D Studio**:
  - Isometric 2.5D anvil workbench with perspective 3D grid, camera presets (`Front / Side / Top / Reset`), wireframe toggle, and touch pinch-to-zoom + inertia.
  - **3D Base Builder & Editor**: `Round / Square / Hex / None` bases (`25–75 mm`), fine scale slider, material preview (`8K Grey / ABS+ Graphite / Bronze`), and draggable `1×1×1 cm` calibration cube & miniature positioning on the grid plane.
  - **Visual Model Picker**: Searchable catalog grid with cached 2D WebP render snapshots and custom `.STL` upload.
  - **VTT Sheet & AI/Art Matcher**: Import JSON character sheets from **D&D Beyond**, **Long Story Short**, or **Foundry VTT**, or match/generate from text prompts & concept art (optional Meshy API key + local matcher fallback).
- **Cart & Order Dispatch**: Multi-item cart with 3D previews, quantity controls, clear-cart confirmation, shipping/payment options, UAH (`₴`) pricing, PostgreSQL persistence, and formatted HTML confirmation emails via SMTP.
- **Role-Based Auth & Admin CMS**: `scrypt` + HMAC-SHA256 JWT authentication, customer order history, print pipeline status updates (`new`, `printing`, `cured`, `shipped`, `completed`), KPI overview, and catalog CRUD with `.STL` uploads (up to 80 MB).
- **Responsive Mobile & Themed UI**: Auto-detection of OS theme & language (`UA` / `EN`), `View Transition` theme switching (`Daylight Workshop` / `Night Forge`), forged steel & bronze UI, and mobile bottom navigation with horizontal swipe gestures.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite 6, Three.js (`STLLoader`), Nginx (SPA routing, gzip, immutable `.STL` cache) |
| **Backend** | Node.js 22, Fastify 5 (`@fastify/cors`), TypeScript, Nodemailer, native `crypto` (`scrypt`, HMAC-SHA256) |
| **Database** | PostgreSQL 16 (`pg`, automatic schema initialization & seed data) |
| **Mail Sandbox** | Mailpit (local SMTP server + web inbox UI) |
| **Package Manager** | pnpm workspaces |
| **Infrastructure** | Docker, Docker Compose (AMD64 & ARM64), GitHub Actions self-hosted Raspberry Pi deploy |

---

## Project Structure

```text
forgemini/
├── apps/
│   ├── api/                 # Fastify REST API, auth, PostgreSQL pool, Mailpit mailer, STL uploads
│   └── web/                 # React + Three.js frontend, public .STL assets, Nginx config
├── packages/
│   └── shared/              # Shared TypeScript interfaces & domain types
├── scripts/                 # Helper scripts for fetching/preparing binary .STL models
├── docker-compose.yml       # Multi-container orchestration (postgres, mailpit, api, web, optional cloudflared)
├── pnpm-workspace.yaml      # pnpm workspace & build approval config
├── .env.example             # Environment configuration template
└── package.json             # Monorepo root scripts
```

---

## Getting Started

### Prerequisites

- Docker & Docker Compose v2
- *(Optional, for local development outside Docker)* Node.js 20+ & pnpm

### 1. Run with Docker Compose (Recommended)

```bash
git clone https://github.com/IllyaChuhalo/ForgeMini.git
cd ForgeMini
cp .env.example .env
```

Edit `.env` to replace the `change_me_*` placeholders (`DB_PASSWORD`, `AUTH_SECRET`, `ADMIN_PASSWORD`) with strong values, then start the stack:

```bash
docker compose up -d --build
```

Once running, services are bound to localhost by default (`BIND_ADDR=127.0.0.1`):

- **Web App**: `http://localhost:3000`
- **API Health**: `http://localhost:4000/api/health`
- **Mailpit Inbox**: `http://localhost:8025`
- **PostgreSQL**: `localhost:5433`

### 2. Local Workspace Build (Optional)

```bash
pnpm install
pnpm run build
```

Run individual workspaces in watch mode after starting `postgres` and `mailpit` via Docker:

```bash
docker compose up -d postgres mailpit
pnpm dev:api
pnpm dev:web
```
