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

- Docker Engine with the Compose plugin (`docker compose version`)
- A Neovim config in `~/.config/nvim` (or set `NVIM_CONFIG_DIR` to another folder)
- A [Nerd Font](https://www.nerdfonts.com/) in your terminal, for the icons

No need to install Go, Node, or PostgreSQL locally: they run in the container, together with Neovim.

---

## Quick start

All commands run **on your computer, from the repository root**.

### First time

```bash
cp .env.example .env                    # only if you have no .env yet; fill it in
export COMPOSE_FILE=docker-compose.dev.yml
docker compose up -d --build            # build the image, start the containers
docker compose exec devcontainer bash .devcontainer/post-create.sh
```

The last command downloads the Go modules, runs `npm ci` in `web/` and applies the database migrations.

`export COMPOSE_FILE=...` lasts for the current terminal only. Add it again in every new terminal (or use [direnv](https://direnv.net/)). **Without it, `docker compose` uses the production file.**

### Every day

Open one terminal (or tmux pane) per line, each with `COMPOSE_FILE` exported:

```bash
docker compose up -d                                                  # start

docker compose exec devcontainer nvim                                 # editor
docker compose exec -w /workspace/adventure-blog/backend devcontainer air          # API  :8080
docker compose exec -w /workspace/adventure-blog/web devcontainer npm run dev      # web  :3000
docker compose exec devcontainer bash                                 # shell
```

Then open <http://localhost:3000>. `air` and `npm run dev` reload on every save; stop them with `Ctrl+C`.

### Stop

```bash
docker compose stop      # pause, keep everything
docker compose down      # remove the containers, keep the data (volumes)
docker compose down -v   # also DELETE the database, Neovim plugins and Claude login
```

---

## Neovim in the container

Neovim runs inside the container, so language servers see the same Go and Node as the app.

- **Config:** your `~/.config/nvim` is mounted, not copied. Edits apply on both sides.
- **Plugins:** kept in a separate Docker volume, so your host install is untouched.
- **First start:** lazy.nvim, Mason and Treesitter download everything; wait for them to finish, then restart `nvim`. lazy.nvim may update `lazy-lock.json` in your config (check with `git -C ~/.config/nvim diff`).
- **Claude Code:** installed for `claudecode.nvim`. Log in once with `docker compose exec devcontainer claude`.
- **Git:** commit and push from your computer. The container has no Git identity or SSH keys.
- **Version:** to match a newer host Neovim, change `NVIM_VERSION` in `.devcontainer/Dockerfile` and rebuild.

### Clipboard (Wayland, optional)

To make `"+y` / `"+p` use your desktop clipboard, add the second file and recreate the container:

```bash
export COMPOSE_FILE=docker-compose.dev.yml:docker-compose.clipboard.yml
docker compose up -d
```

This gives the container access to your Wayland session. Running `up` from a terminal without the second file removes that access again.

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
│   ├── Dockerfile            # Development image (Go, Node, Neovim, tools)
│   └── post-create.sh        # One-time setup (dependencies, migrations)
├── docker-compose.yml            # Container orchestration (production)
├── docker-compose.dev.yml        # Container orchestration (development)
└── docker-compose.clipboard.yml  # Optional Wayland clipboard (development)
```

---

## Available services

| Service | URL / Host | Notes |
|---|---|---|
| Go API | `http://localhost:8080` | started manually with `air` |
| Next.js web app | `http://localhost:3000` | started manually with `npm run dev` |
| PostgreSQL | `localhost:5432` | started automatically |

Ports are open on `127.0.0.1` only. Stop the production stack first: it uses 8080 and 3000 too.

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

Migrations are located in `backend/migrations/`. To apply them, from a shell in the container (`docker compose exec devcontainer bash`):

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

## API documentation

The API is documented with OpenAPI, generated from annotations (`// @Summary`, `// @Router`, ...) above each handler in `backend/internal/handler/` by [swag](https://github.com/swaggo/swag). The generated files live in `backend/docs/` and **are committed** (the production image build needs them).

- **Browse it**: with the backend running, open <http://localhost:8080/docs> (Swagger UI). Enabled by default in dev; in production set `ENABLE_DOCS=true`.
- **Authenticated routes**: log in via `POST /auth/login`, click **Authorize** and paste `Bearer <token>`.
- **Regenerate** after changing a handler annotation, a request/response type or a route (in the container, from `backend/`):

```bash
go generate ./...
```

A new endpoint needs its annotation block copied from a neighbouring handler, plus the route in `internal/server/server.go`.

---

## Useful commands

On your computer:

```bash
# PostgreSQL logs
docker compose logs postgres
```

In a container shell (`docker compose exec devcontainer bash`), from the repository root:

```bash
# Access the database with psql
psql "$DATABASE_URL"

# Go: format, lint, build, test
cd backend
goimports -w .
golangci-lint run ./...
go build ./...
go test ./...

# Frontend: lint, production build
cd ../web
npm run lint
npm run build
```

---

## Rebuilding the dev container

After changing `.devcontainer/Dockerfile`:

```bash
docker compose up -d --build
```

Go modules, Neovim plugins and the database live in Docker volumes, so they survive rebuilds.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `service "devcontainer" is not running` or `no such service` | export `COMPOSE_FILE`, then `docker compose up -d` |
| `port is already allocated` | stop whatever uses 3000, 8080 or 5432 (often the production stack) |
| Permission errors on project files | the container user has UID 1000; check yours with `id -u` |
| Broken Neovim plugins after an update | `docker compose down`, then `docker volume rm adventure-blog-dev_nvim-data` |

---

## Using VS Code too

With the [Dev Containers](https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-containers) extension, open the folder and run `Dev Containers: Reopen in Container`. It uses the same image and containers as the commands above, and runs `post-create.sh` for you.

To use VS Code and Neovim together:

1. Open VS Code first (`Reopen in Container`).
2. In your terminals, export `COMPOSE_FILE=docker-compose.dev.yml` and use `docker compose exec ...` as usual.
3. Do not run a plain `docker compose up -d` while VS Code is connected: it recreates the container and disconnects VS Code. If you need to start something, use `docker compose up -d --no-recreate`.

Closing VS Code leaves the containers running; stop them with `docker compose stop`. After changing `.devcontainer/`, run `Dev Containers: Rebuild Container`.
