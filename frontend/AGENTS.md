# Frontend Project Rules

Project scope, system boundaries, and shared-contract rules are defined in [`../ARCHITECTURE.md`](../ARCHITECTURE.md) and must also be followed.

## Basic Rules

1. Never start the development server on your own.
2. Never install dependencies or libraries on your own. Instead, suggest them to the user, who will install them manually.

## Git Commits

1. Follow Conventional Commits format when writing git commit messages: `<type>(<optional-scope>): <short description in imperative mood>`. Choose one primary type that accurately represents the change (`feat`, `fix`, `refactor`, `style`, `build`, `perf`, `docs`, `test`, `chore`). Use `style` only for formatting changes that do not affect behavior. Split unrelated changes into separate commits.

## Code Review

1. Code reviews should identify business-logic inconsistencies, errors, bugs, scalability issues, security issues, and similar concrete problems.

## Styling

1. Use Tailwind CSS for component styling across the app.
2. The base styles are defined in `frontend/src/styles.css`.
3. If a style is needed globally, define it in `frontend/src/styles.css`.
4. Prioritize accessibility (a11y) when building reusable components with Tailwind CSS, shadcn/ui, and Radix UI in `frontend/src/components/ui`.

## State Management

1. Use Zustand for shared state management.
2. Prefer global state management only when a piece of state/data is required across multiple pages/routes or components; otherwise, always define local state.

## Date Handling

1. Use Luxon for handling date and time operations.

## Routing

1. Use TanStack Router for application routing.
2. Follow file-based routing conventions in `frontend/src/routes`.
3. Use `createFileRoute` to define route definitions, keeping route files lightweight by delegating UI and business logic to feature components in `frontend/src/features/`.

## Utility Functions

1. Define utility functions in `frontend/src/lib` only if they are needed across the entire app (e.g., `cn` function combining `clsx` and `tailwind-merge`).

## Feature Structure

1. Place features (also called modules) inside the `frontend/src/features` folder.
2. Each module can contain relevant subfolders such as `api`, `components`, `pages`, `store`, `utils`, `tests`, `types`, `validations`, etc. Only create these folders when needed.
3. Maintain separation of concerns by keeping domain logic, state, and UI encapsulated within their respective feature modules.

## Testing

1. Use Vitest for application testing.
2. Write relevant test cases for behavior changes, bug fixes, and functionality with meaningful logic or user interaction. Trivial or non-functional changes do not always require tests.
3. Run the relevant tests after changes that affect behavior, including features, bug fixes, and behavior-changing refactors. Documentation-only and other non-functional changes may skip test execution.
