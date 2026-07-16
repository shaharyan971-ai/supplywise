#!/bin/bash
# SupplyWise - Docker Desktop setup
# Installs all dependencies via Docker; reuses PostgreSQL/Redis images from Docker Hub

set -e

echo "SupplyWise - Docker Desktop Setup"
echo "================================="

# Check Docker is running
if ! docker info >/dev/null 2>&1; then
  echo "Error: Docker Desktop is not running. Please start Docker Desktop and try again."
  exit 1
fi

# Create .env from example if missing
if [ ! -f .env ]; then
  if [ -f .env.docker.example ]; then
    cp .env.docker.example .env
    echo "Created .env from .env.docker.example"
  else
    echo "Warning: .env.docker.example not found. Create .env manually with DATABASE_URL, REDIS_URL, etc."
  fi
else
  echo ".env already exists"
fi

# Pull base images (reuse if already present)
echo "Pulling base images (reuses existing if present)..."
docker compose pull postgres redis 2>/dev/null || true

# Build and start
echo "Building and starting services..."
docker compose up -d --build

echo ""
echo "SupplyWise is starting. Services:"
echo "  - Web:    http://localhost:3000"
echo "  - Postgres: localhost:5432 (supplywise/supplywise_dev)"
echo "  - Redis:  localhost:6379"
echo ""
echo "To view logs: docker compose logs -f web"
echo "To stop:      docker compose down"
