# ForgeMini — 3D D&D Miniature Workshop

Крафтовий веб-застосунок для 3D-друку настільних DnD-мініатюр (8K SLA) із інтерактивним `.STL` переглядачем, імпортом листів персонажа та керуванням замовленнями.

## Стек технологій

* **Frontend**: React 19 + TypeScript + Vite + Three.js (`STLLoader`), Nginx (SPA + `/api` proxy + gzip для `.stl`)
* **Backend**: Node.js + Express + TypeScript (`scrypt` + HMAC JWT автентифікація)
* **База даних**: MySQL 8.4 (авто-міграція та сідинг 14 CC0 `.stl` моделей KayKit)
* **Пошта**: Nodemailer + Mailpit (HTML-чеки та підтвердження замовлень)
* **Інфраструктура**: Docker Compose (ARM64 & x86_64) + опціональний Cloudflare Tunnel (`--profile tunnel`)

---

## Швидкий старт (локально)

```bash
cp .env.example .env
docker compose up -d --build
```

Після запуску сервіси доступні за адресами:
* **Сайт**: `http://localhost:3000`
* **API Health**: `http://localhost:4000/api/health`
* **Mailpit (вхідні листи замовлень)**: `http://localhost:8025`

### Тестові акаунти
* **Адміністратор майстерні**: `admin@forgemini.local` / `ForgeAdmin2026!`
* **Клієнт-гравець**: `hero@forgemini.local` / `HeroPass2026!`

---

## Розгортання на Raspberry Pi (64-bit Raspberry Pi OS / Ubuntu ARM64)

### 1. Встановлення Docker та Docker Compose

На Raspberry Pi виконайте:

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
newgrp docker
```

Переконайтесь, що використовується 64-бітна ОС (`uname -m` має показати `aarch64`), адже офіційний образ `mysql:8.4` підтримує `arm64`/`amd64`. Для оптимізації пам'яті в `docker-compose.yml` вже налаштовано `--innodb-buffer-pool-size=128M` та `--performance-schema=OFF`.

### 2. Клонування та запуск проєкту

```bash
git clone https://github.com/IllyaChuhalo/ForgeMini.git
cd ForgeMini
cp .env.example .env
# За бажанням змініть AUTH_SECRET та паролі БД у .env
docker compose up -d --build
```

---

## Як відкрити сайт іншим людям

### Варіант А — Найшвидший (без пробросу портів та без білого IP, працює навіть за CGNAT)

Вбудований профіль `tunnel` запускає `cloudflared` і миттєво видає публічний HTTPS-адрес виду `https://....trycloudflare.com`:

```bash
docker compose --profile tunnel up -d --build
docker compose logs -f cloudflared
```

Скопіюйте з логів згенерований URL `https://*.trycloudflare.com` та надішліть його будь-кому. Посилання працює, поки контейнер запущено (при перезапуску тунелю URL зміниться).

### Варіант Б — Постійний домен через Cloudflare Zero Trust Tunnel

1. У Cloudflare Dashboard → **Zero Trust → Networks → Tunnels** створіть тунель на `http://web:80`.
2. Вкажіть отриманий `CLOUDFLARE_TUNNEL_TOKEN` у `.env` і запускайте тунель з `--token` для фіксованого домену.

### Варіант В — Локальна мережа або проброс портів на роутері

1. У домашній мережі сайт одразу доступний за IP Raspberry Pi: `http://<IP_RASPBERRY_PI>:3000`.
2. Для доступу з інтернету через роутер налаштуйте Port Forwarding зовнішнього порту `80` (або `3000`) → на локальний IP Raspberry Pi і порт `3000` (або вкажіть `WEB_PORT=80` у `.env` перед запуском `docker compose up -d`).
