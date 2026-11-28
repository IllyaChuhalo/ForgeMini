# ForgeMini

A full-stack web application and 3D workshop for browsing, customizing, and ordering 3D-printed tabletop D&D miniatures (8K SLA resin) directly from binary `.STL` models.

## Features

- **Interactive 3D `.STL` Viewer**: Real-time Three.js preview with shared WebGL rendering, 360° turntable rotation, spring-loaded vertical tilt (`±30°`), mesh dimensions (`mm`), estimated resin volume (`cm³`), and studio Day/Night lighting.
- **Miniature Catalog & Filtering**: Category filters (`Heroes & Warriors`, `Mages`, `Monsters & Bosses`), scale filters (`28 mm`, `32 mm`, `75 mm`), full-text search, and direct add-to-cart.
- **Anvil 3D Studio**:
  - Select from catalog models or drop custom `.STL` files for instant inspection.
  - Import character JSON sheets from **D&D Beyond**, **Long Story Short**, or **Foundry VTT** to automatically match a miniature sculpt.
  - Match or generate models from text prompts or concept art via pluggable 3D API adapter (with optional Meshy key and local CC0 fallback).
- **Cart & Order Dispatch**: Multi-item cart with interactive 3D thumbnails, quantity controls, shipping/payment options, MySQL persistence, and formatted HTML confirmation emails via SMTP.
- **Role-Based Auth & Admin CMS**: `scrypt` + HMAC JWT authentication, customer order history, print pipeline status updates (`new`, `printing`, `cured`, `shipped`, `completed`), KPI overview, and catalog CRUD with `.STL` uploads (up to 80 MB) and live front-orientation adjustment.
- **Bilingual & Themed UI**: Instant switching between **Ukrainian (`UA`)** / **English (`EN`)** and **Daylight Workshop** / **Night Forge** themes.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Three.js (`STLLoader`), Nginx (SPA routing + gzip) |
| **Backend** | Node.js 22, Express, TypeScript, Nodemailer, native `crypto` (`scrypt`, HMAC-SHA256) |
| **Database** | MySQL 8.4 (`mysql2`, automatic schema migration & seed data) |
| **Mail Sandbox** | Mailpit (local SMTP server + web inbox UI) |
| **Infrastructure** | Docker, Docker Compose (AMD64 & ARM64) |

---

## Project Structure

```text
forgemini/
├── apps/
│   ├── api/                 # Express REST API, auth, MySQL pool, Mailpit mailer, STL uploads
│   └── web/                 # React + Three.js frontend, public .STL assets, Nginx config
├── packages/
│   └── shared/              # Shared TypeScript interfaces & domain types
├── scripts/                 # Helper script for preparing starter binary .STL models
├── docker-compose.yml       # Full multi-container orchestration (mysql, mailpit, api, web)
├── .env.example             # Environment configuration template
└── package.json             # NPM workspaces monorepo root
```

---

## Getting Started

### Prerequisites

- Docker & Docker Compose v2
- *(Optional, for local development outside Docker)* Node.js 20+ & npm

### 1. Run with Docker Compose (Recommended)

```bash
git clone https://github.com/IllyaChuhalo/ForgeMini.git
cd ForgeMini
cp .env.example .env
```

Edit `.env` to replace the `change_me_*` placeholders (`DB_PASSWORD`, `MYSQL_ROOT_PASSWORD`, `AUTH_SECRET`, `ADMIN_PASSWORD`) with strong values, then start the stack:

```bash
docker compose up -d --build
```

Once running, services are bound to localhost by default (`BIND_ADDR=127.0.0.1`):

- **Web App**: `http://localhost:3000`
- **API Health**: `http://localhost:4000/api/health`
- **Mailpit Inbox**: `http://localhost:8025`
- **MySQL**: `localhost:3307`

### 2. Local Workspace Build (Optional)

```bash
npm install
npm run build
```

Run individual workspaces in watch mode after starting `mysql` and `mailpit` via Docker:

```bash
docker compose up -d mysql mailpit
npm run dev --workspace=@forgemini/api
npm run dev --workspace=@forgemini/web
```
