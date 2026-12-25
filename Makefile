SHELL := /bin/bash

COMPOSE_FILE := docker-compose.local.yml
PNPM := pnpm
DOCKER := docker
DOCKER_COMPOSE := $(DOCKER) compose -f $(COMPOSE_FILE)

.DEFAULT_GOAL := help

.PHONY: help setup init up install env build dev start stop down restart logs status clean \
        db-up db-down db-migrate db-seed db-seed-if-empty db-reset studio db-studio services services-down \
        check-deps check-env check-db check-local-db prepare-packages prod-deploy

## help: Display available Make targets and descriptions
help:
	@echo ""
	@echo "  ========================================================"
	@echo "    Tutly Local Development Environment Makefile"
	@echo "  ========================================================"
	@echo ""
	@echo "  Usage: make [target]"
	@echo ""
	@echo "  Main Targets:"
	@echo "    setup       Run full local setup (env, install, db-up, db-migrate, seed if empty)"
	@echo "    dev         Start the development server (Next.js app)"
	@echo "    start       Start infrastructure services and launch dev server"
	@echo "    stop        Stop local infrastructure services and dev background tasks"
	@echo "    restart     Restart local infrastructure containers"
	@echo "    status      Show status of infrastructure services and database"
	@echo "    logs        Stream logs from local infrastructure containers"
	@echo "    build       Build all monorepo packages and applications"
	@echo "    install     Install workspace dependencies via pnpm"
	@echo "    env         Create .env from .env.example if missing"
	@echo "    clean       Stop containers and remove Docker volumes"
	@echo ""
	@echo "  Database Targets:"
	@echo "    db-up       Start PostgreSQL, MinIO, Redis containers"
	@echo "    db-down     Stop PostgreSQL, MinIO, Redis containers"
	@echo "    db-migrate  Generate Prisma client and push schema to database"
	@echo "    db-seed     Replace local data with the dummy seed data"
	@echo "    db-reset    Reset database schema and re-seed dummy data"
	@echo "    studio      Open Prisma Studio database management GUI"
	@echo ""
	@echo "  Aliases:"
	@echo "    up, init    Alias for 'make setup'"
	@echo "    down        Alias for 'make stop'"
	@echo "    services    Alias for 'make db-up'"
	@echo ""

## check-deps: Verify that required tools (node, pnpm, docker) are installed
check-deps:
	@command -v node >/dev/null 2>&1 || { echo "Error: Node.js is required but not installed."; exit 1; }
	@command -v $(PNPM) >/dev/null 2>&1 || { echo "Error: pnpm is required but not installed."; exit 1; }
	@command -v $(DOCKER) >/dev/null 2>&1 || { echo "Error: Docker is required but not installed."; exit 1; }
	@$(DOCKER) compose version >/dev/null 2>&1 || { echo "Error: Docker Compose is required but not installed."; exit 1; }

## env: Copy .env.example to .env if .env does not already exist
env:
	@if [ ! -f .env ]; then \
		echo "Creating .env from .env.example..."; \
		cp .env.example .env; \
	else \
		echo ".env already exists, skipping copy."; \
	fi

check-env: env

# Seeding wipes data, so only allow it against a local database.
check-local-db: env
	@node -e 'require("dotenv").config({ quiet: true }); let h = ""; try { h = new URL(process.env.DATABASE_URL).hostname; } catch {} if (!["localhost", "127.0.0.1", "[::1]"].includes(h)) { console.error("Refusing to continue: DATABASE_URL must point at a local database (got \"" + (h || "unset") + "\")."); process.exit(1); }'

## install: Install all dependencies using pnpm
install: check-deps
	@echo "Installing workspace dependencies..."
	$(PNPM) install

## db-up: Start local infrastructure containers (PostgreSQL, MinIO, Redis)
db-up: check-deps
	@echo "Starting local infrastructure services..."
	$(DOCKER_COMPOSE) up -d --wait db minio redis
	$(DOCKER_COMPOSE) up -d minio-setup
	@$(DOCKER_COMPOSE) wait minio-setup >/dev/null
	@echo "All infrastructure services are ready."

services: db-up

## db-down: Stop local infrastructure containers
db-down: check-deps
	@echo "Stopping infrastructure services..."
	$(DOCKER_COMPOSE) down

services-down: db-down

## db-migrate: Generate Prisma client and push schema to database
db-migrate: env check-deps
	@echo "Generating Prisma Client and pushing database schema..."
	$(PNPM) --filter @tutly/db db:generate
	$(PNPM) --filter @tutly/db db:push

## db-seed: Replace local data with the dummy seed data
db-seed: check-local-db check-deps
	@echo "Loading seed data into database..."
	$(PNPM) --filter @tutly/db db:seed

db-seed-if-empty: check-local-db check-deps
	@count=$$($(DOCKER_COMPOSE) exec -T db psql -U postgres -d tutly_local -tAc 'SELECT COUNT(*) FROM "User"' 2>/dev/null || echo 0); \
	if [ "$${count:-0}" = "0" ]; then \
		$(MAKE) db-seed; \
	else \
		echo "Database already has $$count users, skipping seed (run 'make db-seed' to replace them)."; \
	fi

## db-reset: Force reset database schema and re-seed data
db-reset: check-local-db check-deps
	@echo "Resetting database schema and re-seeding..."
	$(PNPM) --filter @tutly/db exec prisma db push --force-reset
	$(PNPM) --filter @tutly/db db:seed

## studio: Start Prisma Studio for database browsing
studio: env check-deps
	@echo "Starting Prisma Studio..."
	$(PNPM) --filter @tutly/db db:studio

db-studio: studio

prepare-packages:
	$(PNPM) --filter @tutly/logger build

## setup: Perform complete local development environment setup
setup: check-deps env install db-up db-migrate db-seed-if-empty prepare-packages
	@echo ""
	@echo "========================================================"
	@echo "  Tutly local setup completed successfully!"
	@echo "========================================================"
	@echo ""
	@echo "  Run 'make dev' to start the web application."
	@echo "  Run 'make studio' to open Prisma Studio."
	@echo ""

init: setup
up: setup

## dev: Start the web application in development mode
dev: check-deps env prepare-packages
	@echo "Starting development server..."
	set -a && . ./.env && set +a && $(PNPM) run dev:web

## start: Start infrastructure services and launch dev server
start: db-up dev

## stop: Stop infrastructure services and background studio processes
stop: db-down
	@pkill -f "prisma studio" 2>/dev/null || true
	@echo "All local services stopped."

down: stop

## restart: Restart infrastructure containers
restart: check-deps
	@echo "Restarting infrastructure containers..."
	$(DOCKER_COMPOSE) restart

## logs: View logs from infrastructure containers
logs: check-deps
	$(DOCKER_COMPOSE) logs -f

## check-db: Verify database connection
check-db: env check-deps
	@echo "Checking database connection..."
	@if $(PNPM) --filter @tutly/db exec prisma db execute --stdin <<< "SELECT 1" >/dev/null 2>&1; then \
		echo "Database connection successful."; \
	else \
		echo "Database connection failed. Run 'make db-up' and 'make db-migrate'."; \
		exit 1; \
	fi

## status: Show status of infrastructure services and database
status: check-deps
	@echo "--- Container Status ---"
	@$(DOCKER_COMPOSE) ps
	@echo ""
	@echo "--- Database Status ---"
	@$(MAKE) --no-print-directory check-db

## build: Build all monorepo workspace packages
build: check-deps
	@echo "Building all workspace packages..."
	$(PNPM) run build

## clean: Stop infrastructure containers and remove volumes
clean: check-deps
	@echo "Cleaning local infrastructure containers and volumes..."
	$(DOCKER_COMPOSE) down -v
	@echo "Clean completed."

prod-deploy:
	@echo "Building and deploying production Docker image..."
	@docker network inspect app_network >/dev/null 2>&1 || docker network create app_network
	docker compose -f docker-compose.prod.yml build
	docker compose -f docker-compose.prod.yml up -d --no-recreate web
	COMPOSE_FILE=docker-compose.prod.yml ops/rolling/update.sh web
	docker compose -f docker-compose.prod.yml up -d --no-build
