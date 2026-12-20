#!/usr/bin/env bash
# One-time project setup, safe to run again. From the host:
#   docker compose exec devcontainer bash .devcontainer/post-create.sh
# The tools themselves are installed by .devcontainer/Dockerfile.
set -e

# Run from the repository root, wherever the script is called from.
cd "$(dirname "${BASH_SOURCE[0]}")/.."

echo "──────────────────────────────────────────"
echo " Adventure Blog — post-create setup"
echo "──────────────────────────────────────────"

echo "→ Marking Claude Code onboarding as completed..."
# CLAUDE_CONFIG_DIR is /home/vscode/.claude, the container's own named volume
# (nothing is read from the host). A Dockerfile step would be hidden by that
# mount, so it is done here. Merge into the existing file rather than
# overwriting it, to keep the login and settings already stored in the volume.
node -e '
const fs = require("fs");
const file = (process.env.CLAUDE_CONFIG_DIR || process.env.HOME + "/.claude") + "/.claude.json";
let cfg = {};
try { cfg = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { if (e.code !== "ENOENT") throw e; }
cfg.hasCompletedOnboarding = true;
fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + "\n");
'

echo "→ Downloading Go modules..."
(cd backend && go mod download)

echo "→ Installing frontend dependencies..."
(cd web && npm ci)

echo "→ Applying database migrations..."
migrate -path backend/migrations -database "$DATABASE_URL" up

echo "✓ Setup complete. Happy coding!"
