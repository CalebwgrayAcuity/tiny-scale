# How Tiny Scale works: containers + PostgreSQL

Tiny Scale is a small browser game, but it's built the way we'd build any of our apps: an **app server** and a
**PostgreSQL database**, each running in its own container and described entirely by files in this repo. This page
explains the pieces so the same pattern can be applied to our other apps.

## The one-sentence version

> The repo doesn't just contain the code. It contains a recipe for the whole running system: which database,
> which version, how the pieces connect, and how to check they're healthy. So it runs the same on a laptop, in a
> Codespace, in CI, or on a cloud host.

## Ways to try it

| You have… | Do this | You get |
|---|---|---|
| Just a browser | Open the **GitHub Pages** link in the README | The game, with scores saved in your browser only |
| A GitHub account | **Code → Codespaces → Create codespace**, then `docker compose up --build` | The full app + Postgres stack, running in the cloud, with no installs |
| Docker Desktop | Clone, then `docker compose up --build`, then open http://localhost:8080 | The full stack on your machine |

Nobody needs to install Node, PostgreSQL, or any libraries. That's the point.

## The moving parts

```mermaid
flowchart LR
    B[Browser<br/>game + three.js] -- "GET /, /js/*" --> W
    B -- "POST /api/scores<br/>GET /api/scores" --> W
    subgraph compose["docker compose (one private network)"]
        W["web container<br/>Node 22 · server.js<br/>port 8080"] -- "SQL over db:5432" --> D[("db container<br/>PostgreSQL 17<br/>volume: pgdata")]
    end
```

| File | What it is | Analogy |
|---|---|---|
| `Dockerfile` | Recipe for the **web** image: start from Node 22, install dependencies, copy our code, run `server.js` | The build sheet for one machine |
| `compose.yaml` | Declares **both** services, their settings, ports, health checks, and the data volume | The wiring diagram for the whole system |
| `db/schema.sql` | Tables, constraints and a view. The server applies it on start-up, and it's safe to rerun | The database's blueprint |
| `server/server.js` | Serves the game files and a 4-endpoint JSON API backed by Postgres | The app |
| `.devcontainer/` | Tells Codespaces to build a cloud machine with Docker + Node | A pre-configured dev laptop on demand |
| `.github/workflows/` | CI: test, run the real stack, publish the image, publish the static game | The assembly line |

### Key ideas, in plain terms

- **Image vs. container.** An *image* is the packaged app (like an installer). A *container* is a running copy of it.
  We build the `web` image ourselves. The `db` image (`postgres:17-alpine`) is the official one, pulled as is.
- **Services find each other by name.** Inside compose, the app connects to `db:5432`. No IP addresses, and nothing
  is hard-coded per machine. The connection string comes from the `DATABASE_URL` environment variable.
- **Health checks and start order.** `db` reports healthy only when `pg_isready` succeeds, and `web` waits for that
  (`depends_on: condition: service_healthy`). The server also retries its DB connection, so it recovers if the
  database restarts.
- **Data lives in a volume, not the container.** Containers are disposable. `docker compose down` deletes them,
  but scores survive in the `pgdata` volume. Only `docker compose down -v` wipes the data.
- **Configuration through environment variables.** The same image runs anywhere. To point it at a different
  database (for example a managed cloud Postgres), you change `DATABASE_URL`, not the code.
- **Validation in two layers.** The API validates input, and the table has `CHECK` constraints (e.g. hits can't exceed
  shots), so bad data is rejected even if someone bypasses the app.

## The CI pipeline (`.github/workflows/container.yml`)

Every push runs three jobs:

1. **Unit tests**: plain Node, no containers.
2. **Compose smoke test**: GitHub spins up a fresh Linux machine and runs `docker compose up --wait`. Then it hits
   the API, saves a score, and queries **real PostgreSQL** to confirm the row is there. If the app can't talk to its
   database, the build goes red.
3. **Publish**: on `main`, the image is pushed to **GitHub Container Registry** as
   `ghcr.io/calebwgrayacuity/tiny-scale:latest`. Any server with Docker can now run it with `docker pull`; no
   source code or build step is needed there.

A second workflow (`pages.yml`) publishes the static game to GitHub Pages.

## Postgres in a container vs. a hosted database

| | Postgres container (this repo) | Managed Postgres (Azure, AWS RDS, Supabase, Render, etc.) |
|---|---|---|
| Best for | Local dev, demos, CI, tests | Production |
| Setup | Already in `compose.yaml` | Created in the provider's console |
| Backups, failover, patching | Our job | The provider's job |
| App changes needed | None | None: just a different `DATABASE_URL` |

The usual pattern is a container database for development and testing and a managed one in production, with the same
app image in both.

## Applying this to our other apps

For an existing app, the checklist is:

1. **Write a `Dockerfile`** for the app: base image for its language, install dependencies, copy code, start command.
2. **Move config into environment variables**: database URL, API keys, ports. No hard-coded hosts or secrets.
3. **Write a `compose.yaml`** with the app plus its database (and anything else it needs, like a cache or a worker).
4. **Put the schema in the repo** (a `schema.sql` or a migration tool) so the database can be rebuilt from scratch.
5. **Add health checks** so dependants wait for readiness.
6. **Add a CI smoke test** that runs the real stack and checks a round trip through the database.
7. **Publish the image** to a registry. Hosting then means "run this image with these environment variables."

## Things to know before putting something like this on the internet

- Change the default database password (`.env`) and don't publish the Postgres port publicly. Here it's exposed on
  5433 only so we can inspect it locally.
- Secrets go in the host's secret store or GitHub Actions secrets, never in the repo.
- This demo's API has no authentication, so anyone could post a score. Real apps need auth on write endpoints.

## Poke at the database yourself

```bash
docker compose exec db psql -U tiny -d tinyscale
```
```sql
\dt                                   -- list tables
SELECT * FROM leaderboard LIMIT 10;   -- the view the API reads from
SELECT player_name, count(*), max(score) FROM runs GROUP BY player_name;
```
