# Status

The claims pilot is built: all six phases of `docs/PLAN.md` are done.

## What's built

- `backend/`: FastAPI on SQLite. The database, `backend/undercover.db`, is built from `data/` on first start. The API reads the claims queue, claims, policies with their plan limits, customers' claim history, the policy wording and the handlers. It also works a claim: `start_claim`, `add_step` and `list_steps`, `record_decision`, `pay_claim` and `sign_off`. A claim is waiting, in progress, waiting for sign-off or decided.
  - The $1,000 rule is enforced here: `pay_claim` refuses any amount over the payout approval limit in `data/company.json`, and only a handler's `sign_off` pays it.
  - A test checks that every operation has an `operation_id`, a one-line docstring and only required inputs.
- `agent/`: the UnderCover Agent, LangChain's `create_agent` on OpenRouter (`openai/gpt-6-luna` with low reasoning effort, or `MODEL_NAME`). Its entry point is `run(claim_id, thread_id)`.
  - It reads its instructions from the backend (`backend/instructions.md`, served by `get_instructions`).
  - It has six tools, each a backend operation: `get_claim`, `get_policy`, `get_claim_history`, `get_policy_wording`, `record_decision` and `pay_claim`. It has no tool to sign off.
  - It posts a step to the backend for each tool it uses and each message it writes.
  - It retries a rate-limited model call for up to about a minute. OpenRouter limits new accounts to 20 requests a minute, and a claim takes about five, so a run of the whole queue on a new account goes at about four claims a minute.
- `dashboard/`: React, Vite and TypeScript, styled from `docs/BRAND.md` in light and dark mode.
  - The queue (`/`) shows the count of claims in each status and every claim in queue order with its status and decision. It refreshes every 2 seconds.
  - The agent's instructions (`/instructions`) are shown read only.
  - A claim's page (`/claims/<id>`) shows the claim in full: the story, the items, the documents, the policy and the customer's claim history. It also shows the agent's decision with its reason, section and payment, and the agent's work step by step. It refreshes every second while it's open, so the agent's last steps and a sign-off from another screen show up without a reload.
  - When a payout is over $1,000, a handler is chosen on the claim's page and signs off, which pays the claim.
- `e2e/`: Playwright tests of the queue, the instructions and a claim's page. They play the agent through the API, including a payment over $1,000 that is refused until a handler signs off. They run on their own servers (backend on port 8001, dashboard on 5174) and their own database, `backend/undercover-e2e.db`, rebuilt each run. So `npm run e2e` never changes the data in `npm run dev` and can run alongside it.

## How to run it

- `uv sync` and `npm install` install everything.
- `npm run dev` starts the backend on port 8000 and the dashboard on port 5173.
- `uv run -m agent` works every waiting claim in queue order, and `uv run -m agent CLM-1001` works one claim. The backend must be running (`npm run dev`). Each prints the outcome and the agent's summary. A claim left in progress by a run that stopped partway can be worked again by its id.
- `uv run -m backend.seed` rebuilds the database from `data/`, which resets the queue.
- `npm run check` runs every check.

## Not built yet

- The agent works from the policy wording alone, as the spec asks for the pilot, so claims that need the claims manual may come out differently from a handler's decision.
- Nothing scores the agent against the handlers' decisions in `data/evals/`, and nothing in the product reads that folder.
- There is no sign-in, so anyone at the dashboard can sign off, and any program that can reach the backend can call `sign_off`. The agent can't, because it has no tool for it.
