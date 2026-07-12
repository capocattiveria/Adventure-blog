# Adventure Blog

Web application for sharing travel adventures. Backend in Go, frontend in Next.js (React), PostgreSQL database.

---

## Stack

| Layer | Technology |
|---|---|
| Backend API | Go 1.25, [chi](https://github.com/go-chi/chi) router, [pgx](https://github.com/jackc/pgx) (PostgreSQL driver), [golang-jwt](https://github.com/golang-jwt/jwt) (auth), bcrypt (password hashing) |
| Frontend | Next.js 16 (React 19), react-markdown + remark-gfm (Markdown rendering), rehype-highlight (code syntax highlighting) |
| Database | PostgreSQL 16 |
| Hot reload | Air (backend), Next.js dev server (frontend) |
| DB migrations | golang-migrate |
| Linting | golangci-lint (backend), ESLint (frontend) |

---

## Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed and running
- [VS Code](https://code.visualstudio.com/) with the [Dev Containers](https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-containers) extension

No need to install Go, Node, or PostgreSQL locally — everything runs inside the container.

---

## Quick start

### 1. Open the project in VS Code

```bash
git clone <repo-url>
cd adventure-blog
code .
```

### 2. Start the Dev Container

When VS Code detects the `.devcontainer/devcontainer.json` file, it shows a notification in the bottom-right corner:

> **Reopen in Container**

Click the button. Alternatively: `Ctrl+Shift+P` → `Dev Containers: Reopen in Container`.

VS Code will build the container, start PostgreSQL, and install all Go tools automatically. The first time takes a few minutes; subsequent rebuilds are much faster thanks to the Docker volumes that act as cache.

### 3. Start the backend

Open a terminal inside VS Code (`Ctrl+` `` ` ``) — you're already inside the container.

```bash
cd /workspace/adventure-blog/backend
air
```

`air` builds and starts the Go server, restarting it automatically on every save. The API will be available at `http://localhost:8080`.

### 4. Start the frontend

Open another terminal inside VS Code.

```bash
cd /workspace/adventure-blog/web
npm install   # first time only
npm run dev
```

This starts the Next.js dev server with hot reload. The web app will be available at `http://localhost:3000` and talks to the backend at `http://localhost:8080` by default (override with `NEXT_PUBLIC_API_URL` in a `web/.env.local` file if needed).

---

## Project structure

**Backend**

```
backend/
├── cmd/api/              # Entrypoint (main.go)
├── internal/
│   ├── db/               # Database connection
│   ├── handler/          # HTTP handlers (auth, health, posts)
│   ├── middleware/       # Middleware (JWT auth)
│   ├── model/            # Domain models (user, post)
│   ├── repository/       # Data access (users, posts)
│   └── server/           # Server/router setup
├── migrations/           # SQL migrations (golang-migrate)
├── Dockerfile            # Production Docker image
├── Dockerfile.dev        # Development Docker image
└── .air.toml             # Hot reload configuration
```

**Frontend**

```
web/
├── app/                  # App Router (pages, layout)
├── components/           # React components (LoginForm, PostCard, ...)
├── services/             # API clients (auth, post)
├── types/                # Shared TypeScript types
└── Dockerfile
```

**Root**

```
adventure-blog/
├── backend/                  # Go API
├── web/                      # Next.js frontend
├── .devcontainer/
│   ├── devcontainer.json     # Dev Container configuration
│   └── post-create.sh        # Setup script (Go tools, dependencies)
├── docker-compose.yml        # Container orchestration (production)
└── docker-compose.dev.yml    # Container orchestration (development)
```

---

## Available services

| Service | URL / Host | Notes |
|---|---|---|
| Go API | `http://localhost:8080` | started manually with `air` |
| Next.js web app | `http://localhost:3000` | started manually with `npm run dev` |
| PostgreSQL | `localhost:5432` | started automatically |

### PostgreSQL credentials (default)

```
host:     localhost
port:     5432
database: adventure_blog
user:     adventure
password: adventure_secret
```

Customizable via environment variables in the `.env` file (create it with `cp .env.example .env` and edit the values).

---

## Database migrations

Migrations are located in `backend/migrations/`. To apply them:

```bash
# Apply all pending migrations
migrate -path backend/migrations -database "$DATABASE_URL" up

# Roll back one migration
migrate -path backend/migrations -database "$DATABASE_URL" down 1
```

The `$DATABASE_URL` variable is already available inside the container:
```
postgres://adventure:adventure_secret@postgres:5432/adventure_blog?sslmode=disable
```

---

## Useful commands

```bash
# Check PostgreSQL logs
docker compose logs postgres

# Access the database with psql
psql "$DATABASE_URL"

# Format Go code
goimports -w .

# Run the Go linter
golangci-lint run ./...

# Manual build (no hot reload)
go build ./...

# Run Go tests
go test ./...

# Run the frontend linter
cd web && npm run lint

# Build the frontend for production
cd web && npm run build
```

---

## Rebuilding the Dev Container

If you add new tools or modify `devcontainer.json`:

`Ctrl+Shift+P` → `Dev Containers: Rebuild Container`

Go modules and tool binaries are stored in persistent Docker volumes, so rebuilding doesn't re-download everything from scratch.
