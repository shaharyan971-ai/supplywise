# SupplyWise Web - Monorepo
# Uses Node 20; installs all dependencies inside container (no host node_modules needed)
FROM node:20-alpine

# Install pnpm
RUN corepack enable && corepack prepare pnpm@10.29.3 --activate

WORKDIR /app

# Copy workspace config (lock file optional - pnpm will create on first install)
COPY package.json pnpm-workspace.yaml ./
COPY turbo.json ./
# Copy all packages and apps
COPY apps ./apps
COPY packages ./packages

# Install dependencies (runs in container - reuses Docker layer cache)
# Use --no-frozen-lockfile when pnpm-lock.yaml is absent; add retries for flaky network
RUN pnpm config set fetch-retries 5 && pnpm config set fetch-retry-mintimeout 20000 && \
  (test -f pnpm-lock.yaml && pnpm install --frozen-lockfile || pnpm install --no-frozen-lockfile)

# Generate Prisma client
RUN pnpm --filter database db:generate 2>/dev/null || true

EXPOSE 3000

# Default: dev server (override in docker-compose for prod)
CMD ["pnpm", "run", "dev", "--filter", "web"]
