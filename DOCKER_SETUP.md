# SupplyWise - Docker Desktop Setup

All dependencies (PostgreSQL, Redis, Node.js, Python) are installed and run via Docker Desktop. No need to install pnpm, Node, or PostgreSQL on your host machine.

## Prerequisites

- **Docker Desktop** installed and running
- Project at `/Users/gadgetzone/Documents/Supplywise`

## Quick Start

```bash
# One-time setup
./setup-docker.sh

# Or manually
cp .env.docker.example .env   # Edit .env with your Clerk keys if needed
docker compose up -d --build
```

## What Gets Installed

| Service   | Image              | Port | Reuses Docker Hub |
|-----------|--------------------|------|-------------------|
| PostgreSQL| postgres:16-alpine | 5432 | Yes               |
| Redis     | redis:7-alpine    | 6379 | Yes               |
| Web       | Built from Dockerfile | 3000 | Node 20 base      |
| ML        | Built from apps/ml/Dockerfile | 8000 | Python 3.11 base  |

- **node_modules** are installed inside the web container (no host disk usage)
- **pnpm** installs all workspace packages in the container
- **Prisma** schema is pushed automatically on first start

## Commands

```bash
# Start all services
docker compose up -d

# View web logs
docker compose logs -f web

# Stop all
docker compose down

# Rebuild after package.json changes
docker compose up -d --build web

# Run ML service (optional, Phase 2)
docker compose --profile ml up -d
```

## Environment Variables

Copy `.env.docker.example` to `.env`. The docker-compose overrides `DATABASE_URL` and `REDIS_URL` to point at containerized services. Add your Clerk, Fynd, and Amazon keys when ready.

## Troubleshooting

- **Docker not running**: Start Docker Desktop first
- **Port 5432 in use**: Stop local PostgreSQL or change the port in docker-compose.yml
- **Build fails**: Ensure Docker has enough memory (Settings > Resources > Memory >= 4GB)
