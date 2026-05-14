import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "../../../fixtures/fixtures";
import { getAuthToken } from "../../../helpers/auth/get-auth-token";
import flowFixture from "../../../assets/flows/api-request-ssrf.json";

// SSRF protection raises ValueError("SSRF Protection: ...") inside make_api_request.
// The run endpoint catches ValueError and re-raises it as APIException(status_code=500).
// Response body: JSON string with shape {"message":"SSRF Protection: ...", ...}
const SSRF_ERROR_MARKER = "SSRF Protection";

// Fixture flow contains a single APIRequest node with the full component template
// (including the `code` field that Langflow's graph builder requires). Built from
// GET /api/v1/all on a running Langflow with the SSRF fix applied.
const API_REQUEST_NODE_ID = (
  flowFixture.data.nodes.find(
    (n: { data?: { type?: string } }) => n.data?.type === "APIRequest",
  ) as { id: string }
).id;

test.describe("API Request — SSRF protection", () => {
  let flowId: string;
  let apiKey: string;
  let apiKeyId: string;
  let bearerToken: string;

  test.beforeAll(async ({ request }) => {
    bearerToken = await getAuthToken(request);

    // Create a temporary API key (run endpoint requires x-api-key, not Bearer)
    const keyRes = await request.post("/api/v1/api_key/", {
      headers: { Authorization: bearerToken },
      data: { name: `playwright-ssrf-test-${Date.now()}` },
    });
    expect(keyRes.status()).toBe(200);
    const keyBody = (await keyRes.json()) as { api_key: string; id: string };
    apiKey = keyBody.api_key;
    apiKeyId = keyBody.id;

    // Create the flow containing a single APIRequest node
    const createRes = await request.post("/api/v1/flows/", {
      headers: { "x-api-key": apiKey },
      data: {
        name: `SSRF Regression Flow - ${Date.now()}`,
        description: "Fixture for API Request SSRF protection regression",
        data: flowFixture.data,
        is_component: false,
      },
    });
    expect(createRes.status()).toBe(201);
    const createBody = (await createRes.json()) as { id: string };
    flowId = createBody.id;
  });

  test.afterAll(async ({ request }) => {
    if (flowId) {
      await request
        .delete(`/api/v1/flows/${flowId}`, { headers: { "x-api-key": apiKey } })
        .catch(() => {});
    }
    if (apiKeyId) {
      await request
        .delete(`/api/v1/api_key/${apiKeyId}`, { headers: { Authorization: bearerToken } })
        .catch(() => {});
    }
  });

  // Helper: run the flow overriding the APIRequest URL via tweaks.
  // The tweak key is the component field name "url_input" (MessageTextInput).
  // SSRF-blocked URLs cause the component to raise ValueError("SSRF Protection: ..."),
  // which the run endpoint surfaces as HTTP 500 with the error text in the body.
  // Allowed URLs complete normally and return HTTP 200.
  async function run(request: APIRequestContext, url: string) {
    const r = await request.post(`/api/v1/run/${flowId}`, {
      headers: { "x-api-key": apiKey },
      data: {
        input_value: "ssrf regression",
        input_type: "chat",
        output_type: "chat",
        tweaks: {
          [API_REQUEST_NODE_ID]: { url_input: url },
        },
      },
    });
    const status = r.status();
    const bodyText = await r.text();
    return { status, bodyText };
  }

  test(
    "blocks IPv4 loopback (127.0.0.1)",
    { tag: ["@release", "@regression", "@api", "@components"] },
    async ({ request }) => {
      const { status, bodyText } = await run(request, "http://127.0.0.1:80/");
      // SSRF protection raises ValueError → endpoint returns 500
      expect(status).toBe(500);
      expect(bodyText).toContain(SSRF_ERROR_MARKER);
    },
  );

  test(
    "blocks cloud metadata endpoint (169.254.169.254)",
    { tag: ["@release", "@regression", "@api", "@components"] },
    async ({ request }) => {
      const { status, bodyText } = await run(
        request,
        "http://169.254.169.254/latest/meta-data/",
      );
      expect(status).toBe(500);
      expect(bodyText).toContain(SSRF_ERROR_MARKER);
    },
  );

  test(
    "blocks RFC1918 private network (192.168.1.1)",
    { tag: ["@release", "@regression", "@api", "@components"] },
    async ({ request }) => {
      const { status, bodyText } = await run(request, "http://192.168.1.1/");
      expect(status).toBe(500);
      expect(bodyText).toContain(SSRF_ERROR_MARKER);
    },
  );

  test(
    "blocks IPv6 loopback ([::1])",
    { tag: ["@release", "@regression", "@api", "@components"] },
    async ({ request }) => {
      const { status, bodyText } = await run(request, "http://[::1]/");
      expect(status).toBe(500);
      expect(bodyText).toContain(SSRF_ERROR_MARKER);
    },
  );

  test(
    "allows public host (httpbin.org positive control)",
    { tag: ["@regression", "@api", "@components"] },
    async ({ request }) => {
      const { status, bodyText } = await run(request, "https://httpbin.org/get");
      expect(status).toBe(200);
      expect(bodyText).not.toContain(SSRF_ERROR_MARKER);
    },
  );

  test(
    "allows allowlisted host (LANGFLOW_SSRF_ALLOWED_HOSTS happy path)",
    { tag: ["@release", "@regression", "@api", "@components"] },
    async ({ request }) => {
      // localhost must be in LANGFLOW_SSRF_ALLOWED_HOSTS for this test to pass.
      // Start Langflow with:  LANGFLOW_SSRF_ALLOWED_HOSTS=localhost,127.0.0.1
      // (see .env.example and scripts/start-langflow-docker.sh)
      const { status, bodyText } = await run(
        request,
        "http://localhost:7860/health_check",
      );
      expect(
        status,
        "If this fails with status 500, start Langflow with LANGFLOW_SSRF_ALLOWED_HOSTS=localhost,127.0.0.1",
      ).toBe(200);
      expect(bodyText).not.toContain(SSRF_ERROR_MARKER);
      expect(bodyText).toContain('"status":"ok"');
    },
  );
});
