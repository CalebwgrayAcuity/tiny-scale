# Tiny Scale

A first-person shooter where you're a 10 cm toy soldier defending a giant kitchen from a wind-up toy army.
Built with three.js, plus a Node API and PostgreSQL, all containerized with Docker.

**▶ Play now (browser-only scores):** https://calebwgrayacuity.github.io/tiny-scale/

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/CalebwgrayAcuity/tiny-scale)
&nbsp; Run the full Docker + PostgreSQL stack in your browser with nothing to install. Once it opens, run `docker compose up --build`
and open port **8080** from the **Ports** tab.

**📘 How it works / how to apply this to our apps:** [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md)

## Play it three ways

| How | Command | Leaderboard |
|---|---|---|
| **Docker (the experiment)** | `docker compose up --build` → http://localhost:8080 | PostgreSQL |
| Node directly (needs a Postgres) | `npm install && DATABASE_URL=postgres://… npm start` | PostgreSQL |
| Static file / GitHub Pages | Serve the `public/` folder (e.g. `npx serve public`) | This browser only |
| GitHub Codespaces | Click the badge above → `docker compose up --build` | PostgreSQL (inside the Codespace) |

The game checks `api/health` at start-up. If the API is reachable it saves to Postgres; otherwise it quietly
falls back to `localStorage`. The menu shows which one is active (green dot = PostgreSQL).

> Opening `public/index.html` straight from disk (`file://`) won't work. Browsers block ES modules there, so use one of the options above.

## Getting started (step by step)

### Option A: Docker + PostgreSQL (recommended)

**1. Install Docker Desktop (one time).**
- Windows: https://www.docker.com/products/docker-desktop/ → install → restart if asked. Docker Desktop uses WSL 2; accept the
  prompt to enable it if one appears.
- Mac: same link; pick Apple Silicon or Intel to match your Mac.
- Open Docker Desktop and wait until it says **Engine running** (bottom-left). Leave it open while you play.

**2. Unzip `tiny-scale.zip`** somewhere easy, e.g. `Documents\tiny-scale`. You should see `compose.yaml`, `Dockerfile`,
`public\` etc. directly inside that folder.

**3. Open a terminal in that folder.**
- Windows: open the folder in File Explorer → click the address bar → type `powershell` → Enter.
- Mac: right-click the folder in Finder → *New Terminal at Folder* (or `cd ~/Documents/tiny-scale` in Terminal).
- Check you're in the right place: `dir` (Windows) or `ls` (Mac) should list `compose.yaml`.

**4. Start it:**
```bash
docker compose up --build
```
The first run downloads Postgres and Node images and installs packages (1–3 min, needs internet). It's ready when you see:
```
web-1  | [http] Tiny Scale running at http://localhost:8080
web-1  | [db] schema applied, database ready
```
Keep this terminal open; it shows live logs, including a line each time a score is saved.

**5. Play:** open **http://localhost:8080** in Chrome, Edge or Firefox → type a call sign → **PLAY** → click once on the
game to capture the mouse. Press **Esc** to get your mouse back.

**6. Stop it:** press `Ctrl+C` in the terminal, or from another terminal in the same folder run `docker compose down`.
Scores are kept. Next time just run `docker compose up` (add `--build` again only after changing code).
To run it in the background instead: `docker compose up -d --build`, then `docker compose logs -f web` to watch.

### Option B: Just the game, no Docker

Needs Python 3 (Mac has it; on Windows install from python.org or the Microsoft Store). In a terminal in the
`tiny-scale` folder:
```bash
cd public
python -m http.server 8000        # on Mac use: python3 -m http.server 8000
```
Open **http://localhost:8000**. This loads three.js from the internet and saves scores in the browser only (grey dot on
the menu). Double-clicking `index.html` will **not** work, because browsers block game modules opened as files.

### Troubleshooting

| Symptom | Fix |
|---|---|
| `Cannot connect to the Docker daemon` / `error during connect` | Docker Desktop isn't running. Open it and wait for *Engine running*. |
| `no configuration file provided: not found` | Your terminal isn't in the folder with `compose.yaml`. `cd` into it. |
| `port is already allocated` (8080 or 5433) | Something else uses that port. In `compose.yaml` change `"8080:8080"` to `"8081:8080"` (then use http://localhost:8081), or `"5433:5432"` to `"5434:5432"`. |
| Page loads but the screen stays black / menu never appears | Press F12 → Console tab and look for a red error. Hard-refresh with `Ctrl+Shift+R`. |
| Mouse won't lock / can't look around | Click inside the game window once. Some browsers block mouse capture for about a second after you press Esc, so wait a moment and click again. |
| Menu shows a grey dot ("this browser only") in Docker | The database isn't reachable. Run `docker compose ps`: both services should be `healthy`. Check `docker compose logs db`. |
| Want a clean slate | `docker compose down -v` deletes the database volume, which wipes **all** scores. |

## Controls

WASD move · Shift sprint · Space jump · Mouse aim · Click fire · Right-click zoom (rifle) ·
1/2 or wheel to switch weapons · R reload · Esc pause

**Weapons:** Rubber Band Rifle (hard-hitting, zoom) and Paperclip Blaster (full auto).
**Enemies:** Wind-up Walkers shoot foam darts, Rollbots ram you, Prop Drones (wave 3+) fly up to wherever you're hiding,
and a Tin Brute shows up every 5th wave.
**Routes:** book stacks → chair → table top; toy blocks → bookshelf; pillows → couch; blocks → shoebox fort.

## What's in the box

```
compose.yaml        two services: db (postgres:17-alpine) + web (built from Dockerfile)
Dockerfile          node:22-alpine, installs pg + three, runs as the non-root "node" user
db/schema.sql       runs table + leaderboard view (applied by the server on every start; idempotent)
server/server.js    plain node:http server: static files + /api/* (no framework)
public/             the game (index.html, css, js modules)
tests/              collision-physics unit tests (npm test)
.devcontainer/      GitHub Codespaces config (Docker + Node in the cloud)
.github/workflows/  CI: tests → compose smoke test against real Postgres → publish image to ghcr.io; Pages deploy
docs/               HOW-IT-WORKS.md, the team explainer
```

### API

| Method | Path | Notes |
|---|---|---|
| GET | `/api/health` | `{ ok: true }` when Postgres answers `SELECT 1` |
| GET | `/api/scores?limit=10` | top runs from the `leaderboard` view |
| POST | `/api/scores` | `{ name, score, wave, kills, shots, hits, duration }` → `{ id, rank }` |
| GET | `/api/stats` | total runs, toys broken, best wave, average score, distinct players |

Input is validated in the server *and* by `CHECK` constraints in the table (e.g. `hits <= shots`).

### How the containers fit together

- `web` waits for `db` to pass its `pg_isready` healthcheck (`depends_on: condition: service_healthy`).
- The server also retries the schema on start-up, so it recovers if Postgres restarts.
- The container connects to `db:5432` over the compose network. Postgres is also published on host port
  **5433** so you can poke at it from your machine.
- Data lives in the named volume `pgdata`, so it survives `docker compose down`. To wipe it, run `docker compose down -v`
  (this deletes all scores).
- When the server serves `index.html` it rewrites the three.js CDN URL to `/vendor/three/`, served from the
  image's `node_modules`. The containerized game therefore runs fully offline.

## Experiments to try with Postgres

```bash
# Open a psql shell inside the db container
docker compose exec db psql -U tiny -d tinyscale

# …or from your machine
psql postgres://tiny:tinyscale@localhost:5433/tinyscale
```

```sql
SELECT * FROM leaderboard LIMIT 10;

-- Who's the most accurate (min 50 shots)?
SELECT player_name, round(100.0 * sum(hits) / sum(shots)) AS acc, count(*) AS runs
FROM runs GROUP BY player_name HAVING sum(shots) >= 50 ORDER BY acc DESC;

-- Personal bests with a window function
SELECT DISTINCT ON (player_name) player_name, score, wave, created_at
FROM runs ORDER BY player_name, score DESC;

-- Waves reached, as a histogram
SELECT wave, count(*) FROM runs GROUP BY wave ORDER BY wave;
```

Useful commands:

```bash
docker compose logs -f web          # watch scores being saved
docker compose ps                   # health status of both containers
docker compose restart db           # the web server reconnects automatically
docker compose exec db pg_dump -U tiny tinyscale > backup.sql
```

Changing `POSTGRES_PASSWORD` (via `.env`, see `.env.example`) only takes effect on a fresh volume, because Postgres sets the
password the first time it initializes.
