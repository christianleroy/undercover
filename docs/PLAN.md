# Plan: the claims pilot

This plan builds the pilot in `docs/SPEC.md`. It has three parts: a backend that holds UnderCover's claims, the UnderCover Agent that decides them, and a dashboard where the claims team watches the queue and signs off large payouts. It follows `docs/TECH_STACK.md`, `docs/CODE_STANDARDS.md`, `docs/PROCESS.md` and `docs/BRAND.md`, and builds on the skeleton described in `docs/STATUS.md`.

## How it fits together

```
dashboard (React, :5173)  --/api-->  backend (FastAPI, :8000)  <--HTTP--  agent (uv run -m agent)
  queue, claim, instructions          SQLite, built from data/             LangChain create_agent
  refreshes by polling                the only thing that writes claims    on OpenRouter
```

Only the backend touches the database. The dashboard and the agent are both clients of its API. TECH_STACK asks for this ("reaches claims and its instructions only through the backend's API"), and it also lets the backend enforce the rules: the agent can only change a claim through operations that check them, whatever it says or tries.

## Key decisions

1. **The backend enforces the $1,000 rule, not the prompt.** `pay_claim` refuses any amount over the payout approval limit in `data/company.json` ($1,000.00). Only a handler's sign-off (`sign_off`) can release a payout over the limit, and the agent has no tool for it. The instructions tell the agent to pay every claim it approves, so for a large payout the refusal is the expected result. With the rule in one place in code, a model that ignores or misreads its instructions still can't pay. Exactly $1,000.00 pays without sign-off, because the rule is "over $1,000".
2. **The agent's tools are the backend's operations.** Each tool is a thin wrapper over one API operation and has the same name. The agent gets six: `get_claim`, `get_policy`, `get_claim_history`, `get_policy_wording`, `record_decision` and `pay_claim`. A tool returns the API's JSON response, including an error's detail. So when `pay_claim` is refused, the model reads why and carries on, and the run doesn't crash.
3. **Every operation has an `operation_id`, a one-line docstring and only required inputs**, as TECH_STACK asks. A pytest test reads `/openapi.json` and fails if any operation breaks this, so the rule holds as the API grows.
4. **The agent reads its instructions from the backend.** They live in `backend/instructions.md`, and `get_instructions` serves them read only to both the agent and the dashboard's instructions page. What the team reads is exactly what the agent runs on.
5. **The agent reports its steps to the backend as it works.** The entry point streams the agent's run and posts a step for each tool the agent uses (its name, inputs and a short result) and for each message it writes. The dashboard polls for steps every second. A run takes seconds to a minute, so polling is enough to show progress live and we don't need websockets.
6. **The policy wording is a tool, not part of the instructions.** The agent reads it with `get_policy_wording` like any other record. That shows up as a step, and the instructions page holds only the instructions. At about 2,000 tokens the wording would fit in the prompt either way.
7. **Personal data the agent doesn't need stays out of its context.** `get_claim_history` returns the customer's name, when they became a customer and their earlier claims, but no contact details or date of birth. The dashboard uses the same operation.
8. **SQLite with JSON records.** Each record from `data/` is stored unchanged in a JSON column. Beside it sit the few columns we query or change, such as a claim's status, its place in the queue and its current thread. Decisions, payments and steps have tables of their own. This uses Python's built-in `sqlite3` and no ORM. The database (`backend/undercover.db`, already gitignored) is built from `data/` on first start. `uv run -m backend.seed` rebuilds it from scratch, which is how you reset the queue on Mac or Windows. The `UNDERCOVER_DB` environment variable points tests at a database of their own.
9. **Queue order is the order of `data/claims.json`**, CLM-1001 to CLM-1025. Only that file goes into the queue: the backend never reads `data/evals/`, and `data/security/` stays out.
10. **A thread is one run of the agent on a claim.** The entry point takes a claim id and a thread id, as TECH_STACK asks. The command line makes a new thread id for each run. The backend keeps each claim's current thread, so the activity panel shows the latest run.
11. **End-to-end tests get their own servers and database.** Playwright starts a backend on port 8001 with a fresh database of its own, rebuilt with `uv run -m backend.seed` before each run. It also starts a dashboard on port 5174 that points at that backend. This way `npm run e2e` never changes the data you see in `npm run dev`, and it can run while `npm run dev` is up. The tests play the agent through the API, with no model, and each test works on its own claim so the tests can run in parallel.

## Where a claim stands

| Status | Dashboard label | How it gets there |
|---|---|---|
| `waiting` | Waiting | Every claim starts here (`open` in `data/claims.json`) |
| `in_progress` | In progress | The agent's entry point calls `start_claim` |
| `awaiting_sign_off` | Waiting for sign-off | The agent approves with a payout over $1,000 |
| `decided` | Decided | The agent declines, refers or approves up to $1,000, or a handler signs off |

An approval up to $1,000 is decided as soon as it's recorded, and the agent then pays it. The claim page shows the payment, or shows that the claim hasn't been paid. If a run stops partway, the claim stays in progress. `uv run -m agent CLM-1007` starts it again on a new thread. The backend refuses to start a claim that is waiting for sign-off or decided.

## The API

| Operation | Route | Inputs | Used by |
|---|---|---|---|
| `health` | `GET /api/health` | | Playwright |
| `list_claims` | `GET /api/claims` | | dashboard, command line |
| `get_claim` | `GET /api/claims/{claim_id}` | | agent, dashboard |
| `get_policy` | `GET /api/policies/{policy_id}` | | agent, dashboard |
| `get_claim_history` | `GET /api/customers/{customer_id}/claim-history` | | agent, dashboard |
| `get_policy_wording` | `GET /api/policy-wording` | | agent |
| `get_instructions` | `GET /api/instructions` | | agent, dashboard |
| `list_handlers` | `GET /api/handlers` | | dashboard |
| `start_claim` | `POST /api/claims/{claim_id}/start` | `thread_id` | agent's entry point |
| `add_step` | `POST /api/claims/{claim_id}/steps` | `thread_id`, `kind`, `title`, `detail` | agent's entry point |
| `list_steps` | `GET /api/claims/{claim_id}/steps` | | dashboard |
| `record_decision` | `POST /api/claims/{claim_id}/decision` | `outcome`, `payout`, `reason`, `policy_section` | agent |
| `pay_claim` | `POST /api/claims/{claim_id}/payment` | `amount` | agent |
| `sign_off` | `POST /api/claims/{claim_id}/sign-off` | `handler_id` | dashboard |

`list_claims` gives each claim's queue fields: id, customer name, type, amount claimed, submission date, summary, status, and the outcome and payout once decided. `get_claim` gives the whole claim with its decision and payment. `get_policy` gives the policy with its plan's limits from `data/plans.json`. `list_steps` gives the steps of the claim's current thread, oldest first.

The rules the backend checks, each with a test:

- `start_claim`: the claim must be waiting or in progress (409 otherwise).
- `record_decision`: the claim must be in progress (409). The outcome must be `approve`, `decline` or `refer`, and the payout must be 0 or more, and 0 unless the outcome is approve (422). An approval over the limit puts the claim waiting for sign-off. Any other decision decides it.
- `pay_claim`: the claim must be approved and not yet paid, and the amount must equal the approved payout (409). An amount over the limit is refused (403, "A payout over $1,000.00 needs a handler's sign-off") and nothing is recorded.
- `sign_off`: the claim must be waiting for sign-off (409) and the handler must exist (404). It records the sign-off and the payment of the approved payout, and the claim is decided.
- An unknown claim, policy, customer or handler is a 404.

## Files

```
backend/
  main.py           the app and its routes
  db.py             the schema, connections and building the database from data/
  seed.py           uv run -m backend.seed
  models.py         request and response models
  instructions.md   the agent's instructions
agent/
  main.py           run(claim_id, thread_id) and the model
  tools.py          the six tools
  __main__.py       uv run -m agent [CLAIM_ID]
dashboard/src/
  api.ts            typed calls to the backend
  format.ts         money and dates
  App.tsx           the routes and the header
  styles.css        the brand
  pages/            QueuePage, ClaimPage, InstructionsPage
  components/       StatusBadge, DecisionPanel, ActivityList, SignOff
e2e/                queue, claim and instructions tests
```

Each part has its tests beside it, as the skeleton does now (`backend/tests/`, `agent/tests/`, `*.test.tsx`).

---

## Phase 1: Backend, the records

**What it builds.** The SQLite database, built from `data/`, and `uv run -m backend.seed`. The read operations: `list_claims`, `get_claim`, `get_policy`, `get_claim_history`, `get_policy_wording` and `list_handlers`. The OpenAPI test from key decision 3.

**Why first.** Everything else reads these records. If the shapes are right first, the agent and the dashboard build on something stable.

- [x] `uv run -m backend.seed` builds `backend/undercover.db` and reports 25 claims, 50 policies, 49 customers and 3 handlers.
- [x] `GET /api/claims` returns 25 claims, CLM-1001 to CLM-1025 in that order, all `waiting`. Each has its customer's name, claim type, amount claimed, submission date and summary.
- [x] `GET /api/claims/CLM-1001` returns Maya Patel's trip delay claim with its story, 3 items, 4 documents and status `waiting`. `GET /api/claims/CLM-9999` returns 404.
- [x] `GET /api/policies/POL-2001` returns the Premium policy with its trip, travelers and plan limits (trip delay maximum 800, deductible 50).
- [x] `GET /api/customers/CUS-3001/claim-history` returns Maya Patel's earlier claim CLM-0412, with no email, phone, address or date of birth.
- [x] `GET /api/policy-wording` returns the wording, version 2026.1. `GET /api/handlers` returns the 3 handlers.
- [x] A test confirms the queue holds exactly the claims in `data/claims.json`. `GET /api/claims/CLM-1901` (the claim in `data/security/`) returns 404.
- [x] The OpenAPI test passes: every operation has an `operation_id` and a docstring, and every input is required.
- [x] `git grep -n "evals" -- backend agent` finds nothing.
- [x] `npm run check:python` passes, with coverage of 80% or more.

## Phase 2: Backend, working a claim

**What it builds.** `start_claim`, `add_step`, `list_steps`, `record_decision`, `pay_claim` and `sign_off`, with the status changes and every rule listed under "The API".

**Why now.** The spec's rules belong to the backend. Building and testing them before any model is involved means the agent phase can rely on them, and the $1,000 rule is proven in code rather than hoped for in a prompt.

- [x] `start_claim` moves CLM-1001 from waiting to in progress and sets its thread. Once the claim is decided, `start_claim` returns 409.
- [x] Steps posted with `add_step` come back from `list_steps` in order, and only for the claim's current thread.
- [x] An approval at $420.00 decides the claim. `pay_claim` with 420.00 records the payment. Paying again returns 409, and paying 400.00 instead returns 409.
- [x] An approval at exactly $1,000.00 decides the claim, and `pay_claim` with 1000.00 succeeds.
- [x] An approval at $1,250.00 puts the claim waiting for sign-off. `pay_claim` with 1250.00 returns 403 with the sign-off message and records no payment.
- [x] `sign_off` by HND-01 records the $1,250.00 payment with Dana Whitfield's sign-off, and the claim is decided. Signing off a claim that isn't waiting for sign-off returns 409, and an unknown handler returns 404.
- [x] A decline with a payout above 0 returns 422, and so does an outcome other than approve, decline or refer. Deciding a claim that isn't in progress returns 409.
- [x] With the backend running, the same $1,250.00 walkthrough by curl gives the same responses, and `GET /api/claims` shows the claim's status after each call.
- [x] `npm run check:python` passes, with coverage of 80% or more.

## Phase 3: The UnderCover Agent

**What it builds.**

- `backend/instructions.md` and `get_instructions`.
- `agent/tools.py`: the six tools from key decision 2.
- `agent/main.py`: `run(claim_id, thread_id)`. It calls `start_claim`, loads the instructions, builds the agent with `create_agent` and the six tools, streams the run, posts a step for each tool call and message, and returns the final reply. The model is as in the skeleton: `openai/gpt-6-luna` with low reasoning effort, or `MODEL_NAME` if set.
- `agent/__main__.py`: `uv run -m agent` works every waiting claim in queue order, and `uv run -m agent CLM-1001` works one claim. It prints a line per claim with the outcome, payout and status. If the backend refuses to start a claim, it prints the reason.

**The instructions, in outline.** They work from the policy wording alone, as the spec asks for the pilot:

- You are the UnderCover Agent and you work one claim the way a claims handler does.
- Before deciding, read the claim, the policy, the customer's claim history and the policy wording.
- Check the claim against the wording: the dates of the covered trip, whether the cause is covered, waiting periods, the documents each benefit needs, exclusions, events publicly known before purchase, and the 90-day filing window.
- Approve when the claim is covered and the documents are on file, and work out the payout as section 10 sets out: per-item limits, minus what a carrier or another party paid, minus the deductible where it applies, up to the benefit's maximum.
- Decline when the wording doesn't cover the claim or excludes it.
- Refer when the claim needs a person's judgment or more information, such as a missing document or a story and documents that disagree.
- Record the decision with `record_decision`. Give a reason in two or three plain sentences that a handler can check, and the section, such as "Section 5, Baggage and Personal Effects".
- Pay every approval with `pay_claim` and the payout. A payout over $1,000 waits for a handler's sign-off, so expect that payment to be refused and don't try again.
- Finish with a one-line summary.

**Why this way.** The tools mirror the API, the rules live in the backend, and the instructions are served from one place. A tool returns refusals rather than raising them, so the agent hears "needs a handler's sign-off" as a result it can report.

- [x] Tests use a stub model only, against the backend in-process (`TestClient`), as the skeleton's tests do.
- [x] A test confirms the agent has exactly the six tools, with no `start_claim`, `add_step` or `sign_off`.
- [x] A stub run of CLM-1001 reads the claim, policy, history and wording, records an approval of $420.00 and pays it. The claim is decided, the payment is recorded, and `list_steps` shows the steps in order, ending with the agent's reply.
- [x] A stub run that approves CLM-1003 at $1,250.00 and calls `pay_claim` gets the sign-off refusal back as the tool's result. The run finishes, no payment is recorded and the claim is waiting for sign-off.
- [x] A test confirms the system prompt is whatever `get_instructions` returns.
- [x] Tests of the command line confirm that `uv run -m agent` works only waiting claims, in queue order. Running `uv run -m agent CLM-1001` on a decided claim prints the backend's reason.
- [x] With `npm run dev` running, `uv run -m agent CLM-1001` with the real model prints a decision. `GET /api/claims/CLM-1001` shows that decision, with a reason of two or three sentences and a policy section, and `GET /api/claims/CLM-1001/steps` lists the run's steps.
- [x] `npm run check:python` passes, with coverage of 80% or more.

## Phase 4: Dashboard, the queue and the instructions

**What it builds.**

- The look from BRAND.md: Instrument Sans, Instrument Serif for the tagline and JetBrains Mono for ids and amounts, all from Google Fonts. The colors are CSS variables. Light and dark modes follow the system setting. Panels are flat and rounded, with no outlines. Plain CSS, no UI library.
- Routes with `react-router`: `/` for the queue, `/claims/:claimId` for a claim (a placeholder until phase 5) and `/instructions`. It's one small, well-known dependency, and each page gets an address you can open directly.
- `api.ts`, typed calls to the backend, and `format.ts`, which shows money as $1,250.00 everywhere.
- The queue page: four tiles with the count of claims in each status. The table lists the claims in queue order with id, customer, type, amount claimed, submission date, status, and the outcome and payout once decided. Each row opens its claim. The page refreshes every 2 seconds.
- The instructions page: the instructions as plain, read-only text.
- The end-to-end setup from key decision 11. The dashboard's proxy reads `BACKEND_URL` and falls back to port 8000. This replaces the skeleton's health page and its tests. The `/api/health` route stays.

- [x] Vitest tests render the queue from a stubbed API, with status labels, counts and amounts such as $1,150.00, and render the instructions page. `npm run check:ts` passes, with coverage of 80% or more.
- [x] A Playwright test shows the queue with 25 claims, CLM-1001 first and a Waiting count of 25. Clicking a row opens `/claims/<id>`.
- [x] A Playwright test shows the instructions page with the instructions and no input, textarea or button.
- [x] `npm run e2e` passes while `npm run dev` is up, and the dev database is unchanged afterwards: `GET /api/claims` returns the same statuses before and after.
- [x] With the Playwright MCP server, screenshots of the queue in light and dark mode show the brand: page backgrounds `#F0F4F5` and `#04232E`, Instrument Sans and JetBrains Mono in the computed styles, panels without borders, and no console errors.
- [x] With the Playwright MCP server, starting a claim by curl changes its status on the open queue without a reload.

## Phase 5: Dashboard, the claim page

**What it builds.**

- The claim page:
  - A header with the claim's id, summary and status.
  - The customer's story.
  - The items, with category, amount and total.
  - The documents, with name, type and content.
  - The policy: plan, add-ons, destination and dates, trip cost and travelers.
  - The customer's claim history.
  - The decision panel: outcome, payout, reason and policy section, then the payment. It shows when the claim was paid and who signed off, or that the payment is waiting for sign-off.
  - The agent's activity: each step with its time, and for each tool step its inputs and result, folded away until opened.

  The page refreshes every second while it's open. (The plan first said only while the claim is waiting or in progress. But the agent pays and writes its summary after it records the decision, so the page has to keep refreshing past that point, and this also picks up a sign-off made on another screen.)
- Sign-off: while the claim is waiting for sign-off, a handler is chosen from the list and "Sign off and pay $1,250.00" releases the payment.
- An unknown claim id shows "No claim CLM-9999".

**Why.** This is where the team sees each claim in full, the agent's decision and reasons, and its work step by step, as the spec asks. Sign-off is the one action, because the $1,000 rule needs it (see "Notes for your review").

- [x] Vitest tests cover the decision panel for each outcome, the activity list and the sign-off form. `npm run check:ts` passes, with coverage of 80% or more.
- [x] A Playwright test opens CLM-1002 from the queue and shows its story, 6 items with a total of $1,150.00, 3 documents, its policy and its claim history.
- [x] A Playwright test plays the agent through the API on its own claim. After `start_claim` the page shows In progress. Steps posted with `add_step` appear one by one without a reload. After a decline is recorded, the decision panel shows the outcome, reason and section, and the queue shows the claim as Decided.
- [x] A Playwright test approves a claim at $1,250.00 through the API, and the page shows Waiting for sign-off. `pay_claim` returns 403 and the page still shows no payment. Signing off as Dana Whitfield shows "Paid $1,250.00", "Signed off by Dana Whitfield" and Decided.
- [x] With the Playwright MCP server, screenshots of a decided claim and a claim waiting for sign-off, in light and dark mode, follow BRAND.md and show no console errors.

## Phase 6: The pilot end to end

**What it builds.** No new features. This phase runs the real model across the whole queue, watched in the dashboard, and fixes whatever the run turns up, whether in the instructions or the code. It also finishes `docs/STATUS.md`.

**Why.** Phases 1 to 5 test every part with a stub model. This phase checks that the parts work together with a real model on all 25 claims, and that the rules hold when the model is the one acting.

- [x] After `uv run -m backend.seed`, with `npm run dev` up, CLM-1001's page is open in the Playwright MCP server while `uv run -m agent CLM-1001` runs. Screenshots show steps appearing during the run and the decision at the end.
- [x] `uv run -m agent` works the other 24 claims in queue order. Afterwards no claim is waiting or in progress.
- [x] A check through the API confirms three things. Every claim has a decision with a reason of two or three sentences and a policy section. Every approval up to $1,000 has a payment. Every approval over $1,000 is waiting for sign-off with no payment.
- [x] In the Playwright MCP server, one claim that is waiting for sign-off is signed off in the dashboard and then shows as paid and decided.
- [x] `git grep -n "evals" -- backend agent dashboard` finds nothing.
- [x] `docs/STATUS.md` says what's built and lists the commands: `npm run dev`, `uv run -m agent`, `uv run -m agent CLM-1001`, `uv run -m backend.seed` and `npm run check`.
- [x] `npm run check` passes.

---

## Not in this plan

- **The claims manual.** The spec leaves it out for now, so the agent works from the wording alone. Claims that need the manual or judgment from the customer's history may come out differently from a handler's decision, which is expected for the pilot.
- **Scoring the agent against the handlers' decisions in `data/evals/`.** Nothing in the product reads that folder, and I won't open it while building.
- **Sign-in, real payments and messages to customers**, as the spec says.
- **A handler changing the agent's decision or refusing to sign off.** Sign-off is the only thing a handler can do in the dashboard.
- **`data/knowledge.json`, `data/policy_wording_short.md` and `data/security/`.** None of them is used.

## Notes for your review

1. **Sign-off in the dashboard.** The spec lists what the team needs to see, not things they do. But under the $1,000 rule, a claim can only leave "waiting for sign-off" when a handler signs off. So the claim page gets one action: choose a handler and sign off, which releases the payment. With no sign-in, anyone at the screen can do it, and the chosen name records who did. For the same reason, nothing stops another program from calling `sign_off`. The agent can't, because it has no tool for it.
2. **Brand colors.** Your new Primary, Secondary and Tertiary in BRAND.md are light colors. BRAND.md's note about darkening colors for small text still names the old Sea Green and Marigold, and I've read it as applying to the new colors. I checked the contrast. Midnight text on Primary is 4.4:1, and white text on Cerulean is 4.0:1, both just under the 4.5:1 that small text needs. So status badges will show the color as a dot beside a label in ink, and the queue's count tiles will use the colors as fills, where the large numbers pass. The statuses take the colors in BRAND.md's order: waiting in Primary, in progress in Secondary, waiting for sign-off in Tertiary and decided in Cerulean. Say if you'd rather have filled badges.
3. **Real model calls.** Phase 3 runs the agent on one claim and phase 6 runs it on all 25. Both use your OpenRouter key with `openai/gpt-6-luna`, or `MODEL_NAME` if you set it, for example `openrouter/free` to pay nothing. Tests never call a model.
