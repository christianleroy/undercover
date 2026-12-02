# Status

The claims pilot is being built from `docs/PLAN.md`. Phase 1 of 6 is done.

## What's built

- `backend/`: FastAPI on SQLite. The database, `backend/undercover.db`, is built from `data/` on first start. The API reads the claims queue, claims, policies with their plan limits, customers' claim history, the policy wording and the handlers. A test checks that every operation has an `operation_id`, a one-line docstring and only required inputs.
- `agent/`: still the skeleton, with the entry point `run(claim_id, thread_id)` and one tool that calls the health route.
- `dashboard/`: still the skeleton page that shows whether the backend is up.
- `e2e/`: one test of that page.

## How to run it

- `uv sync` and `npm install` install everything.
- `npm run dev` starts the backend on port 8000 and the dashboard on port 5173.
- `uv run -m backend.seed` rebuilds the database from `data/`, which resets the queue.
- `npm run check` runs every check.
