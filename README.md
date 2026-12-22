# Zenith

[![CI](https://github.com/sahilmor/zenith/actions/workflows/ci.yml/badge.svg)](https://github.com/sahilmor/zenith/actions/workflows/ci.yml)

Zenith is a live, shared task board for small teams. Each project has one board; drag a task and
everyone sees it move. It is a Turborepo monorepo with a Next.js web app, an Express/Socket.io API,
MongoDB persistence, and shared TypeScript packages.

## Repository structure

```text
apps/
  web/       Next.js application
  server/    Express, Socket.io, MongoDB, and authentication API
packages/
  config/    Shared environment schemas
  types/     Shared TypeScript contracts
docs/        Architecture and deployment guidance
```

## Requirements and setup

- Node.js 22 LTS
- npm 10
- MongoDB connection string

```bash
cp .env.example .env
cp apps/server/.env.example apps/server/.env
npm install
npm run dev
```

The web app is available at `http://localhost:3000`; the API listens on `http://localhost:4000`.
Health and readiness checks are available at `/health` and `/health/ready`.

The server needs MongoDB, JWT secrets, client URLs, and an email provider (SMTP or Resend) for
sign-up, password reset and invitation emails. See `apps/server/.env.example` for the complete
list. Keep server secrets out of `apps/web/.env` and source control.

## What it does

- One board per project, with drag and drop and live updates
- Tasks with an assignee, due date, priority, labels, subtasks, comments and @mentions
- Workspaces with roles and email invitations
- In-app notifications

## Documentation

- [Architecture](docs/architecture.md)
- [Deployment](docs/deployment.md)

## Common checks

```bash
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
```
