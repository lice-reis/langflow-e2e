import { expect, test } from "../../../fixtures/fixtures";
import { awaitBootstrapTest } from "../../../helpers/other/await-bootstrap-test";
import { getAuthToken } from "../../../helpers/auth/get-auth-token";

const FLOW_BASE = {
  description: "Flow duplicate test",
  data: { nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } },
  is_component: false,
};

test(
  "user can duplicate a flow from the home page dropdown menu",
  { tag: ["@release", "@workspace", "@stable"] },
  async ({ page, request }) => {
    await awaitBootstrapTest(page);

    await page.getByTestId("side_nav_options_all-templates").click();
    await page.getByRole("heading", { name: "Basic Prompting" }).click();

    await expect(page.getByTestId("sidebar-search-input")).toBeVisible({
      timeout: 30000,
    });

    await page.getByTestId("icon-ChevronLeft").first().click();

    await expect(page.getByTestId("home-dropdown-menu").first()).toBeVisible({
      timeout: 30000,
    });

    const authToken = await getAuthToken(request);

    await page.getByTestId("home-dropdown-menu").first().click();
    // Use the testid (not localized text) so the test does not break under i18n
    await expect(page.getByTestId("btn-duplicate-flow")).toBeVisible({
      timeout: 5000,
    });

    // Capture the duplicate's POST response so the assertion scopes to THIS
    // flow's ID. A global count delta would race against any other @stable
    // test that creates/deletes a flow during the poll under workers=2.
    const duplicatePromise = page.waitForResponse((resp) => {
      const url = new URL(resp.url());
      return (
        url.pathname === "/api/v1/flows/" &&
        resp.request().method() === "POST" &&
        resp.status() === 201
      );
    });
    await page.getByTestId("btn-duplicate-flow").click();
    const duplicateFlow = (await (await duplicatePromise).json()) as {
      id: string;
      name: string;
    };

    // Toast confirms the UI committed
    await expect(page.getByText(/duplicated successfully/i).last()).toBeVisible(
      { timeout: 10000 },
    );

    try {
      // Verify via API that the specific duplicated flow persisted server-side
      const getRes = await request.get(`/api/v1/flows/${duplicateFlow.id}`, {
        headers: { Authorization: authToken },
      });
      expect(getRes.status()).toBe(200);
      const fetched = (await getRes.json()) as { name: string };
      expect(fetched.name).toMatch(/Basic Prompting/);
    } finally {
      await request.delete(`/api/v1/flows/${duplicateFlow.id}`, {
        headers: { Authorization: authToken },
      });
    }
  },
);

test(
  "duplicate flow via API auto-suffixes the name on collision",
  { tag: ["@release", "@workspace", "@api", "@stable"] },
  async ({ request }) => {
    const authToken = await getAuthToken(request);
    const originalName = `Flow to Duplicate - ${Date.now()}`;

    const createRes = await request.post("/api/v1/flows/", {
      headers: { Authorization: authToken },
      data: { ...FLOW_BASE, name: originalName },
    });
    expect(createRes.status()).toBe(201);
    const original = await createRes.json();
    expect(original.name).toBe(originalName);

    let duplicateId: string | undefined;
    try {
      // POST again with the SAME name — backend must auto-suffix " (1)" to keep names unique.
      // This mirrors what the UI duplicate button triggers via use-handle-duplicate.ts.
      const duplicateRes = await request.post("/api/v1/flows/", {
        headers: { Authorization: authToken },
        data: { ...FLOW_BASE, name: originalName },
      });
      expect(duplicateRes.status()).toBe(201);
      const duplicate = await duplicateRes.json();
      duplicateId = duplicate.id;

      expect(duplicate.id).not.toBe(original.id);
      expect(duplicate.name).toMatch(
        new RegExp(
          `^${originalName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\(\\d+\\)$`,
        ),
      );

      const listRes = await request.get("/api/v1/flows/", {
        headers: { Authorization: authToken },
      });
      expect(listRes.status()).toBe(200);
      const flowsRaw = await listRes.json();
      // Normalize the list shape for consistency with api-flows-crud.spec.ts:60 —
      // current Langflow returns a bare array, but the codebase guards against the
      // wrapped `{ flows: [...] }` shape that older versions used.
      const flowList = (
        Array.isArray(flowsRaw) ? flowsRaw : (flowsRaw?.flows ?? [])
      ) as Array<{ id: string }>;
      expect(flowList.some((f) => f.id === original.id)).toBe(true);
      expect(flowList.some((f) => f.id === duplicate.id)).toBe(true);
    } finally {
      await request.delete(`/api/v1/flows/${original.id}`, {
        headers: { Authorization: authToken },
      });
      if (duplicateId) {
        await request.delete(`/api/v1/flows/${duplicateId}`, {
          headers: { Authorization: authToken },
        });
      }
    }
  },
);
