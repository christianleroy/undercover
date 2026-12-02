import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { CLAIMS, stubApi } from "./testing";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

function count(label: string) {
  return screen.getByText(label, { selector: "dt" }).nextElementSibling
    ?.textContent;
}

it("shows the queue with its counts, statuses and decisions", async () => {
  stubApi({ "/claims": CLAIMS });
  renderAt("/");
  const link = await screen.findByRole("link", { name: "CLM-1001" });
  expect(link.getAttribute("href")).toBe("/claims/CLM-1001");
  expect(count("Waiting")).toBe("1");
  expect(count("In progress")).toBe("0");
  expect(count("Waiting for sign-off")).toBe("1");
  expect(count("Decided")).toBe("2");
  const row = screen.getByRole("row", { name: /CLM-1002/ });
  expect(within(row).getByText("$1,150.00")).toBeDefined();
  expect(within(row).getByText("Baggage")).toBeDefined();
  expect(within(row).getByText("Jul 20, 2026")).toBeDefined();
  expect(within(row).getByText("Waiting for sign-off")).toBeDefined();
  expect(within(row).getByText("Approved $1,250.00")).toBeDefined();
  expect(screen.getByText("Declined")).toBeDefined();
  expect(screen.getByText("Emergency medical")).toBeDefined();
});

it("says when the queue can't be loaded", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  renderAt("/");
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Could not load the queue: offline",
  );
});

it("shows the agent's instructions read only", async () => {
  stubApi({ "/instructions": { instructions: "# The UnderCover Agent" } });
  renderAt("/instructions");
  expect(await screen.findByText("# The UnderCover Agent")).toBeDefined();
  expect(screen.queryAllByRole("textbox")).toHaveLength(0);
  expect(screen.queryAllByRole("button")).toHaveLength(0);
});

it("says when the instructions can't be loaded", async () => {
  stubApi({});
  renderAt("/instructions");
  expect((await screen.findByRole("alert")).textContent).toBe(
    "Could not load the instructions: No route /instructions",
  );
});

it("shows an unknown claim's address as missing", async () => {
  stubApi({});
  renderAt("/claims/CLM-9999");
  expect(screen.getByText("Loading CLM-9999...")).toBeDefined();
  expect((await screen.findByRole("alert")).textContent).toBe(
    "No route /claims/CLM-9999",
  );
  expect(screen.getByRole("link", { name: "Back to the queue" })).toBeDefined();
});
