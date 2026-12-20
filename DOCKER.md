# Ambiente Docker

Come sono organizzati i container di Adventure Blog e cosa conviene migliorare.

> Basato sulla lettura dei file, compresa la copia di lavoro non ancora committata.
> Nessuna immagine è stata costruita e nessun container avviato.

## In breve

Ci sono due ambienti separati, ognuno con il suo file compose.

| | Sviluppo | Produzione |
|---|---|---|
| File | `docker-compose.dev.yml` | `docker-compose.yml` |
| Servizi | `devcontainer`, `postgres` | `backend`, `web`, `postgres` |
| Codice | montato dal tuo computer | copiato nell'immagine |
| Avvio dell'app | a mano (`air`, `npm run dev`) | automatico |
| Upload | `backend/uploads/` | volume `uploads_data` |
| Password di Postgres | ha un valore predefinito | obbligatoria in `.env` |

## I Dockerfile

| File | Usato da | Cosa fa |
|---|---|---|
| `.devcontainer/Dockerfile` | `docker-compose.dev.yml` | base devcontainer Ubuntu 22.04 più `postgresql-client` |
| `backend/Dockerfile` | `docker-compose.yml` | compila l'API e `migrate`, poi li copia in un'immagine Alpine con utente non root |
| `backend/Dockerfile.dev` | nessun compose | immagine Go 1.22 con `air`; sembra un residuo |
| `web/Dockerfile` | `docker-compose.yml` | tre fasi: dipendenze, build, esecuzione di Next.js `standalone` |

## Sviluppo

VS Code legge `.devcontainer/devcontainer.json`, che:

1. avvia `docker-compose.dev.yml` e si collega al servizio `devcontainer`;
2. aggiunge Go 1.25, Node 20 e Git tramite le *features*;
3. esegue `post-create.sh`, che installa `air`, `goimports`, `golangci-lint` e `migrate` e scarica i moduli Go.

Il container resta acceso con `sleep infinity`. L'app si avvia da due terminali:

```bash
cd backend && air                  # API su :8080
cd web && npm install && npm run dev   # frontend su :3000
```

Le migrazioni si applicano a mano, dalla radice del repository:

```bash
migrate -path backend/migrations -database "$DATABASE_URL" up
```

Postgres si raggiunge come `postgres:5432` dai container e `localhost:5432` dal computer.

## Produzione

```bash
cp .env.example .env    # compila i valori
docker compose up -d --build
docker compose exec backend sh -c 'migrate -path /migrations -database "$DATABASE_URL" up'
```

`NEXT_PUBLIC_API_URL` viene fissato durante la build: se cambia, l'immagine `web` va ricostruita.

## Configurazione

Le variabili stanno in `.env` (ignorato da Git), con il modello in `.env.example`.

| Variabile | Serve a |
|---|---|
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | credenziali del database |
| `JWT_SECRET` | firma dei token |
| `ADMIN_EMAILS` | chi può creare e modificare post |
| `LOGIN_TIMING_DECOY_HASH` | facoltativa |
| `CORS_ORIGIN` | origine del frontend (passata solo in produzione; in sviluppo vale `http://localhost:3000`) |
| `NEXT_PUBLIC_API_URL` | indirizzo dell'API visto dal frontend |
| `BACKEND_PORT`, `WEB_PORT` | porte esposte in produzione |

## Miglioramenti

### 1. Da correggere subito

**L'utente `dev_user` non esiste.** `devcontainer.json` e `post-create.sh` lo usano, ma il Dockerfile non lo crea. Si può rinominare l'utente `vscode` dell'immagine base:

```dockerfile
RUN groupmod --new-name dev_user vscode \
    && usermod --login dev_user --home /home/dev_user --move-home vscode \
    && echo 'dev_user ALL=(root) NOPASSWD:ALL' > /etc/sudoers.d/dev_user \
    && chmod 0440 /etc/sudoers.d/dev_user \
    && rm -f /etc/sudoers.d/vscode
```

**I volumi Go puntano a `/home/vscode`.** Vanno allineati al nuovo utente. Inoltre la feature Go di norma imposta `GOPATH=/go`, quindi la cache dei moduli probabilmente non finisce nel volume. Controlla con `go env GOPATH GOMODCACHE GOCACHE` e monta i volumi sui percorsi indicati, aggiornando anche i `chown` di `post-create.sh`.

**In produzione gli upload rischiano di fallire.** Il backend gira come `adventure`, ma l'immagine non crea `/app/uploads`, quindi il volume nasce di proprietà di root. In `backend/Dockerfile`, prima di `USER adventure`:

```dockerfile
RUN mkdir -p /app/uploads && chown adventure:adventure /app/uploads
```

Un volume già creato va corretto a parte con un `chown`.

**In produzione il frontend può non raggiungere l'API.** La homepage è un Server Component: la richiesta parte dal container `web`, dove `localhost:8080` non è il backend. Serve una variabile solo lato server (per esempio `API_INTERNAL_URL=http://backend:8080`), lasciando `NEXT_PUBLIC_API_URL` al browser. Richiede una modifica in `web/services/`.

**Il comando di migrazione nel commento di `docker-compose.yml` è sbagliato.** `$DATABASE_URL` viene espansa sul tuo computer invece che nel container. La forma corretta è quella in [Produzione](#produzione).

### 2. Sicurezza e affidabilità

- **Porta di Postgres in sviluppo:** `5432:5432` la apre su tutte le interfacce, con una password predefinita nota. Usa `127.0.0.1:5432:5432`.
- **Nomi dei progetti compose:** lanciando a mano il compose di sviluppo dalla radice, il nome del progetto può coincidere con quello di produzione (`adventure-blog`) e condividere il volume `postgres_data`. Aggiungi `name: adventure-blog-dev`.
- **`.dockerignore` assenti:** aggiungili in `web/` (`node_modules`, `.next`, `.env*`) e in `backend/` (`tmp`, `bin`, `uploads`, `.env*`). Senza, i file locali finiscono nella build.
- **Versioni `@latest`:** fissa le versioni di `migrate`, `air`, `goimports` e `golangci-lint`.
- **Healthcheck del backend:** esiste già `/health`; usalo e fai attendere `web` con `condition: service_healthy`.

### 3. Pulizia e comodità

- Elimina `backend/Dockerfile.dev`: non è usato e Go 1.22 è più vecchio di quanto richiede `go.mod` (1.25.11).
- Togli `version: "3.9"` da `docker-compose.dev.yml`: è obsoleto.
- Automatizza le migrazioni con un servizio `migrate` che parte prima del backend.
- Aggiungi `npm ci` per `web/` a `post-create.sh`.
- Pianifica il backup di `postgres_data` e `uploads_data`.
- Aggiorna `README.md`: `docker compose logs postgres` non indica il file di sviluppo.

### Da verificare

- **Contenuti del sito:** `site.yaml`, `intro.md` e `about.md` sono letti a runtime, ma `web/Dockerfile` non li copia esplicitamente. Controlla che siano presenti nell'immagine finale:
  `docker compose exec web ls app/config app/content`
