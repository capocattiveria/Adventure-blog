# Development image: Go, Node, Neovim and every tool the project needs, so that
# plain `docker compose` is enough (no VS Code or devcontainer "features").

FROM golang:1.25-bookworm AS go

FROM node:20-bookworm-slim AS node

FROM mcr.microsoft.com/devcontainers/base:ubuntu-22.04

# Keep NVIM_VERSION in step with `nvim --version` on the host: the same config
# and lazy-lock.json are used on both sides.
ARG NVIM_VERSION=0.11.3

# build-essential: cgo, treesitter parsers, telescope-fzf-native
# ripgrep, fd:     telescope
# python3-venv:    Mason packages written in Python
# wl-clipboard:    only used with docker-compose.clipboard.yml
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        build-essential fd-find postgresql-client python3-venv ripgrep \
        unzip wl-clipboard xz-utils \
    && ln -s /usr/bin/fdfind /usr/local/bin/fd \
    && rm -rf /var/lib/apt/lists/*

# ── Go and Node ────────────────────────────────────────────────────────────
COPY --from=go /usr/local/go /usr/local/go
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

# ── Neovim ─────────────────────────────────────────────────────────────────
RUN arch="$(uname -m | sed 's/aarch64/arm64/')" \
    && curl -fsSL "https://github.com/neovim/neovim/releases/download/v${NVIM_VERSION}/nvim-linux-${arch}.tar.gz" \
        | tar -xz -C /opt \
    && ln -s "/opt/nvim-linux-${arch}/bin/nvim" /usr/local/bin/nvim

# `claude` is what the claudecode.nvim plugin launches
RUN npm install -g @anthropic-ai/claude-code

# ── Go tools ───────────────────────────────────────────────────────────────
# Installed into /usr/local/bin so no volume can hide them.
RUN export PATH="/usr/local/go/bin:$PATH" GOBIN=/usr/local/bin GOPATH=/tmp/go GOCACHE=/tmp/go-cache \
    && go install github.com/air-verse/air@v1.67.4 \
    && go install golang.org/x/tools/cmd/goimports@v0.53.0 \
    && go install golang.org/x/tools/gopls@v0.24.0 \
    && go install github.com/go-delve/delve/cmd/dlv@v1.27.2 \
    && go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.15.0 \
    && go install -tags postgres github.com/golang-migrate/migrate/v4/cmd/migrate@v4.20.1 \
    && rm -rf /tmp/go /tmp/go-cache

# ── Environment ────────────────────────────────────────────────────────────
ENV GOPATH=/home/vscode/go \
    PATH=/home/vscode/go/bin:/usr/local/go/bin:$PATH \
    LANG=C.UTF-8 \
    TERM=xterm-256color \
    COLORTERM=truecolor \
    EDITOR=nvim \
    CLAUDE_CONFIG_DIR=/home/vscode/.claude

# login shells (tmux, `bash -l`) reset PATH, so set the Go directories again
RUN echo 'export PATH="/home/vscode/go/bin:/usr/local/go/bin:$PATH"' > /etc/profile.d/go.sh

# Every volume mount point must already exist and belong to the user: Docker
# copies that ownership into a new volume, otherwise it belongs to root.
RUN cd /home/vscode \
    && mkdir -p go/pkg/mod .cache/go-build .config .local/share/nvim .local/state/nvim .claude \
    && chown -R vscode:vscode go .cache .config .local .claude

USER vscode
