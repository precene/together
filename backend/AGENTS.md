# Backend Project Rules

Project scope, system boundaries, and shared-contract rules are defined in [`../ARCHITECTURE.md`](../ARCHITECTURE.md) and must also be followed.

## Basic Rules

1. Never start the development server on your own.
2. Never install dependencies or libraries on your own. Instead, suggest them to the user, who will install them manually.

## Git Commits

1. Follow Conventional Commits format when writing git commit messages: `<type>(<optional-scope>): <short description in imperative mood>`. Choose one primary type that accurately represents the change (`feat`, `fix`, `refactor`, `style`, `build`, `perf`, `docs`, `test`, `chore`). Use `style` only for formatting changes that do not affect behavior. Split unrelated changes into separate commits.

## Code Review

1. Code reviews should identify business-logic inconsistencies, errors, bugs, scalability issues, security issues, and similar concrete problems.

## Architecture and Module Structure

1. Structure domain features under `backend/src/modules/<module-name>/` following Clean Architecture:
   - `domain/`: Pure business models, entity types, value objects, and domain invariants. Never import frameworks, database libraries, HTTP, or transport modules into domain files.
   - `application/`: Use-case handlers, orchestration logic, application port interfaces (repositories, clocks, stores, ID generators), and use-case error classes.
   - `infrastructure/`: Concrete implementations of application ports (PostgreSQL repositories, in-memory stores, cryptographic utilities).
   - `presentation/`: Delivery mechanisms (Express routers, Socket.IO event handlers, request/response serialization).
2. Keep dependency direction strictly inward: `presentation` and `infrastructure` depend on `application`; `application` depends on `domain`; `domain` has no external dependencies.
3. Place cross-cutting infrastructure in `backend/src/infrastructure/` organized by concern (`database`, `http`, `logging`, `socket`).

## TypeScript and Module System

1. Use ECMAScript Modules (`"type": "module"`) with NodeNext module resolution.
2. All internal relative imports must include the explicit `.js` extension (e.g., `import { ... } from "./session.js"`).
3. Always use the `node:` protocol prefix for Node.js built-in modules (e.g., `node:http`, `node:crypto`).
4. Maintain strict typing across all files; avoid `any`.

## Cross-Boundary Contracts

1. Import all transport data types, Socket.IO event definitions, and validation schemas from `@code-share/contracts`.
2. Never duplicate transport schemas or types within the backend. Validate incoming requests and socket payloads at the presentation boundary using Zod schemas from `@code-share/contracts`.

## HTTP API and Middleware

1. Use Express 5 for HTTP routing and middleware.
2. Keep route files focused on transport mapping: validate payloads, delegate to use cases, and format responses according to shared contracts.
3. Enforce standard security headers with `helmet`, restrict CORS to the configured `FRONTEND_ORIGIN`, and enforce request body size limits (`express.json({ limit: "16kb" })`).
4. Maintain uniform JSON error structures (`{ error: { code, message } }`) and route not-found/unhandled errors through centralized middleware in `backend/src/infrastructure/http/error-handlers.ts`.
5. Propagate and generate request IDs (`x-request-id`) using `pino-http`.

## Real-Time Collaboration and WebSockets

1. Use Socket.IO with strong typing parameterized by `@code-share/contracts` (`AppSocketServer`, `AppSocket`).
2. Scope real-time collaboration rooms to session identifiers (using `sessionRoomName(sessionId)`).
3. Use acknowledgement callbacks with structured result envelopes (`{ ok: true, ... }` or `{ ok: false, error: { code, message } }`) for client-to-server operations.
4. Manage collaborative text editing through Yjs CRDTs, keeping document state synchronization and update handling isolated in dedicated application use cases.

## Persistence and Database

1. Use PostgreSQL with Drizzle ORM (`drizzle-orm`) and a `pg` connection pool.
2. Define database schemas in `backend/src/infrastructure/database/schema.ts`.
3. Manage database schema migrations exclusively through Drizzle Kit (`pnpm run db:generate` and `pnpm run db:migrate`).
4. Keep database interactions decoupled from business logic by accessing tables solely via repository implementations in `infrastructure/` that implement `application/` interfaces.
5. Provide readiness checks for the database connection pool via `backend/src/infrastructure/database/readiness.ts`.

## Configuration and Environment

1. Validate environment variables at application startup using Zod in `backend/src/config/env.ts`. Fail fast with clear error reporting if any required variables are missing or invalid.
2. Avoid reading directly from `process.env` across the codebase; pass typed `AppConfig` to components that require configuration.

## Logging and Observability

1. Use Pino for structured logging; never use `console.log`.
2. Use child loggers with context fields (e.g., `sessionId`, `socketId`, `requestId`) to trace execution across components.
3. Redact sensitive headers (`authorization`, `cookie`) as configured in `backend/src/infrastructure/logging/logger.ts`.

## Background Jobs and Server Lifecycle

1. Implement recurring scheduled tasks in `backend/src/jobs/` with explicit lifecycle management (`start`, `stop`, `runOnce`).
2. Implement clean graceful shutdown handling in `backend/src/server.ts` for `SIGINT` and `SIGTERM`: stop background jobs, close the Socket.IO server, flush pending document state to the database, and end the database connection pool cleanly.

## Testing

1. Use Vitest for backend testing.
2. Write unit tests in `backend/tests/unit/` for domain logic, application use cases, schedulers, and adapters using test doubles (mocks/stubs).
3. Write integration tests in `backend/tests/integration/` for HTTP routes (using `supertest`) and Socket.IO events (using `socket.io-client`).
4. Write relevant test cases for behavior changes, bug fixes, and critical business logic. Run relevant tests after changes affecting functionality.
