# Adventure Blog

Personal travel blog. Monorepo: Go API (`backend/`) + Next.js frontend (`web/`) + PostgreSQL 16. Public readers browse posts; only emails in `ADMIN_EMAILS` can write.

Setup, ports, credentials, troubleshooting: see `README.md` (don't duplicate it here). `DOCKER.md` (Italian) reviews the Docker layout.

## Environment — read first

- Everything runs **inside the dev container**, not on the host. Go, Node, `migrate`, `psql`, `air` exist only there. Run commands via `docker compose exec devcontainer bash` (or `-w <dir>`).
- `COMPOSE_FILE=docker-compose.dev.yml` must be exported, otherwise `docker compose` targets the **production** stack.
- The container does not start the app: run `air` (in `backend/`, :8080) and `npm run dev` (in `web/`, :3000) yourself. Both hot-reload.
- The container has no git identity or SSH keys: commit/push from the host.
- `DATABASE_URL` is preset in the container. Never print or commit `.env`.

## Commands

Backend (from `backend/`):
```bash
go build ./... && go test ./...
go test ./internal/handler -run TestLogin_Success   # single test
golangci-lint run ./...
goimports -w .
```
Migrations (from repo root):
```bash
migrate -path backend/migrations -database "$DATABASE_URL" up
migrate -path backend/migrations -database "$DATABASE_URL" down 1
```
Frontend (from `web/`): `npm run lint`, `npm run build`. There is **no frontend test suite**; `lint` + `build` (type-check) are the verification.

## Backend (Go 1.25, chi, pgx)

Layering, strictly: `handler` → store **interfaces** → `repository` (pgx) → Postgres.
- `internal/server/server.go` is the only place that wires repositories into handlers and holds the full route table. New endpoint = handler method + route there (public / `OptionalAuth` / admin group).
- Handlers depend on interfaces (`PostStore`, `ImageStore`, `UserStore`, …) declared in the handler package, so tests inject fakes — no real DB in tests. Keep it that way; add new repository methods to the interface too.
- Routes: public `GET /posts`, `/posts/years`, `/tags`, `/tags/{slug}`, `/uploads/*`; `GET /posts/{id}` uses `OptionalAuth` (any logged-in user can preview drafts); `/auth/register|login` are rate limited (10 / 5 min / IP, in-memory); everything that writes, plus `/admin/*`, requires `Auth` + `RequireAdmin`.
- Errors are plain text via `http.Error` (the frontend reads the body as text — `readError` in `postService.ts`). Don't switch to JSON errors without updating the frontend.
- Auth: HS256 JWT, claims `sub` / `email` put in context (`middleware.UserIDKey`, `UserEmailKey`). `JWT_SECRET` has **no fallback by design** — missing secret fails closed. Don't add a default. The signing method is pinned to HMAC (algorithm-confusion guard); keep that check.
- Admin = email in `ADMIN_EMAILS` (comma-separated, case-insensitive). Any registered user can log in but gets 403 on admin routes.
- Image uploads: type sniffed from bytes (`http.DetectContentType`), never the client `Content-Type`; 25 MB cap; stored as paths **relative** to `UPLOADS_DIR` (e.g. `2026/07/abc.jpg`), never absolute.
- Slugs: `slug.Generate(title)`; collisions retried (`slugCollisionRetries`).
- Posts: `published_at IS NULL` means draft. IDs are UUIDs.
- Migrations: sequential `NNNNNN_name.{up,down}.sql`, always write both. Currently 000001–000004 (users, posts, post_images, tags + post_tags). Never edit an applied migration — add a new one.
- Tests exist only for auth handler/middleware; follow their fake-store style when adding more.
- `backend/Dockerfile.dev` (Go 1.22) is unused leftover; the real dev image is `.devcontainer/Dockerfile`.

## Frontend (Next.js 16, React 19, TypeScript)

**Next 16 has breaking changes vs. what you know.** Before writing Next-specific code (routing, caching, params, metadata, server/client APIs) read the relevant guide in `web/node_modules/next/dist/docs/` and heed deprecation notices (also stated in `web/AGENTS.md`).

- App Router in `web/app/`. Import alias `@/` = `web/`. Layers: `app/` pages → `components/` → `services/` (API clients) → `types/`.
- `services/postService.ts` maps backend snake_case / nullable shapes (`ApiPost`) to the frontend `Post` type in `fromApi`. Change both sides together when an API field changes. Image URLs are built as `${NEXT_PUBLIC_API_URL}/uploads/${path}`.
- `NEXT_PUBLIC_API_URL` is **baked at build time** (docker build arg in prod). `next.config.ts` derives the `next/image` remote pattern from it — a new backend host needs no manual config, but changing the URL requires a rebuild.
- Auth: JWT stored in `localStorage` under key `token` (`authService.getStoredToken`, SSR-guarded). So admin pages (`app/admin/*`) are client-driven; don't try to read the token in Server Components.
- Site content is file-based, read once per server process and cached in module scope — **edits need a server restart, not a refresh**:
  - `app/config/site.yaml` → `lib/siteConfig.ts` (`name`, `logo`, `postsPerPage`, `socials`). Missing/malformed file falls back to defaults; invalid entries are silently dropped.
  - `app/content/intro.md` (homepage intro, optional) and `app/content/about.md`.
  - Client Components get the config through `GET /api/site-config` / `hooks/useSiteConfig.ts` (they can't use `fs`).
- Post bodies are Markdown (`react-markdown` + `remark-gfm` + `rehype-highlight`), rendered by `PostBody` and previewed in `PostEditorForm`.
- UI follows the light theme of blog.capocattiveria.cc; shared primitives in `components/ui/` (`Button`, `Input`, `Textarea`, `FormError`) — reuse them.

## Deployment shape

- Prod: `docker-compose.yml` (backend, web, postgres; uploads in the `uploads_data` volume; `POSTGRES_PASSWORD` required). Dev: `docker-compose.dev.yml` (project name `adventure-blog-dev`, separate DB volume). Don't run both at once (port clash).
- Backend rate limiter and uploads are single-instance assumptions; scaling out needs a shared store/object storage.
- Env vars: see `.env.example` (`JWT_SECRET`, `ADMIN_EMAILS`, `CORS_ORIGIN`, `NEXT_PUBLIC_API_URL`, `UPLOADS_DIR`, optional `LOGIN_TIMING_DECOY_HASH`). `CORS_ORIGIN` must match the frontend's public origin or the browser blocks every request.

## Conventions

- Comments in the code explain *why* (security rationale, trade-offs) and are in English; keep that style. README/code are English; `DOCKER.md` is Italian.
- Run `go build ./... && go test ./...` after backend changes and `npm run lint && npm run build` after frontend changes before calling work done.
- Don't commit: `.env`, `backend/uploads/`, `backend/tmp/`, `backend/migrations/seed_*.sql` (all gitignored). The stray empty file `clear` in the repo root is junk.
