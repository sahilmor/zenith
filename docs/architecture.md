# Architecture

The platform is organized as a Turborepo monorepo with deployable applications in `apps/` and shared libraries in `packages/`.

- `apps/web` contains the Next.js App Router client.
- `apps/server` contains the Express and Socket.io runtime.
- `packages/types` centralizes shared TypeScript contracts.
- `packages/config` centralizes environment schemas.

## What it does

One feature: a live, shared task board per project.

- A workspace has members and projects. Creating a workspace also creates a first project.
- Every project has exactly one board, created with it, with Todo, In Progress, Review and Done columns.
- REST is the source of truth. After each change the server emits a Socket.io event to the rooms involved, and every tab but the one that made the change refetches what changed. A tab knows its own changes by the `x-tab-id` it sends with each request, which comes back in the event.
- Projects from before the MVP may hold several boards. The app shows the active default one, or else the oldest, and leaves the others in the database.
- Collections from removed features (documents, billing, automations, analytics and so on) are not read or written any more. They were left in place.
