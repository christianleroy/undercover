# Status

The claims pilot is being built from `docs/PLAN.md`. Phases 1 to 3 of 6 are done.

## What's built

- `backend/`: FastAPI on SQLite. The database, `backend/undercover.db`, is built from `data/` on first start. The API reads the claims queue, claims, policies with their plan limits, customers' claim history, the policy wording and the handlers. It also works a claim: `start_claim`, `add_step` and `list_steps`, `record_decision`, `pay_claim` and `sign_off`. A claim is waiting, in progress, waiting for sign-off or decided.
  - The $1,000 rule is enforced here: `pay_claim` refuses any amount over the payout approval limit in `data/company.json`, and only a handler's `sign_off` pays it.
  - A test checks that every operation has an `operation_id`, a one-line docstring and only required inputs.
- `agent/`: the UnderCover Agent, LangChain's `create_agent` on OpenRouter (`openai/gpt-6-luna` with low reasoning effort, or `MODEL_NAME`). Its entry point is `run(claim_id, thread_id)`.
  - It reads its instructions from the backend (`backend/instructions.md`, served by `get_instructions`).
  - It has six tools, each a backend operation: `get_claim`, `get_policy`, `get_claim_history`, `get_policy_wording`, `record_decision` and `pay_claim`. It has no tool to sign off.
  - It posts a step to the backend for each tool it uses and each message it writes.
- `dashboard/`: still the skeleton page that shows whether the backend is up.
- `e2e/`: one test of that page.

## How to run it

- `uv sync` and `npm install` install everything.
- `npm run dev` starts the backend on port 8000 and the dashboard on port 5173.
- `uv run -m agent` works every waiting claim in queue order, and `uv run -m agent CLM-1001` works one claim. The backend must be running (`npm run dev`). Each prints the outcome and the agent's summary. A claim left in progress by a run that stopped partway can be worked again by its id.
- `uv run -m backend.seed` rebuilds the database from `data/`, which resets the queue.
- `npm run check` runs every check.
