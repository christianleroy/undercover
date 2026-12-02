import { defineConfig } from "@playwright/test";

// The tests run on servers and a database of their own, rebuilt for each run,
// so they never change the data in `npm run dev` and can run alongside it.
export default defineConfig({
  testDir: "e2e",
  outputDir: "e2e/test-results",
  reporter: "list",
  use: { baseURL: "http://localhost:5174" },
  projects: [
    { name: "fresh queue", testMatch: "queue.spec.ts" },
    {
      name: "claims",
      testIgnore: "queue.spec.ts",
      dependencies: ["fresh queue"],
    },
  ],
  webServer: [
    {
      command:
        "uv run -m backend.seed && uv run -m uvicorn backend.main:app --port 8001",
      env: { UNDERCOVER_DB: "backend/undercover-e2e.db" },
      url: "http://127.0.0.1:8001/api/health",
    },
    {
      command: "npx vite dashboard --port 5174 --strictPort",
      env: { BACKEND_URL: "http://127.0.0.1:8001" },
      url: "http://localhost:5174",
    },
  ],
});
