# Project Architecture

## Project Summary

Together is an anonymous, real-time collaboration app for live text and code sharing. Users can create a live session, share its URL containing a unique six-character session ID, and edit text or code together in real time. Sessions require no accounts or logins, display only the connected-user count, and expire 24 hours after creation.

## Project Scope

The product deliberately excludes authentication, participant identities, rich-text formatting, IDE and code-execution features, and multiple-file management. Code can still be copied, pasted, and collaboratively edited as plain text.

## Monorepo Structure and System Boundaries

The repository is a pnpm monorepo containing independently buildable and deployable applications:

- **`frontend/`**: The client web application. Frontend-specific rules and preferences are defined in [`frontend/AGENTS.md`](./frontend/AGENTS.md).
- **`backend/`**: The HTTP API, real-time collaboration server, session lifecycle, and persistence service. Backend-specific rules and preferences are defined in [`backend/AGENTS.md`](./backend/AGENTS.md).
- **`packages/contracts/`**: Shared transport contracts and validation schemas crossing the frontend-backend boundary.

### Boundary and Dependency Rules

1. The frontend and backend must not import source code from one another.
2. `packages/contracts/` is the only package intended for imports by both applications.
3. Cross-application session HTTP payloads, Socket.IO events and payloads, and their runtime validation schemas belong in `packages/contracts/`.
4. Shared contracts must remain framework-agnostic and free of UI components, database models, repositories, and application state.
