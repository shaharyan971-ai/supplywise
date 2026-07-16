#!/bin/sh
# SupplyWise Web - Docker entrypoint
# Waits for Postgres, runs migrations, then starts dev server

set -e

echo "Waiting for PostgreSQL..."
until nc -z postgres 5432 2>/dev/null; do
  sleep 1
done
echo "PostgreSQL ready."

echo "Installing dependencies..."
pnpm install

echo "Generating Prisma client..."
pnpm --filter database db:generate || true

echo "Pushing database schema..."
pnpm --filter database db:push || true

echo "Starting dev server..."
exec pnpm run dev --filter web
