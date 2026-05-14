import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "../../../fixtures/fixtures";
import { getAuthToken } from "../../../helpers/auth/get-auth-token";

// SSRF protection raises ValueError("SSRF Protection: ...") inside make_api_request.
// The run endpoint catches ValueError and re-raises it as APIException(status_code=500).
// Response body: JSON string with shape {"message":"SSRF Protection: ...", ...}
const SSRF_ERROR_MARKER = "SSRF Protection";

// Flow node shape derived from SimpleAPITest.json (in backend tests/data) and
// the APIRequestComponent definition in
// src/lfx/src/lfx/components/data_source/api_request.py.
// The node is intentionally standalone (no edges); the run endpoint does not
// require a complete ChatInput→ChatOutput graph to execute individual components.
const API_REQUEST_NODE_ID = "APIRequest-ssrf01";

function buildFlowData() {
  return {
    nodes: [
      {
        id: API_REQUEST_NODE_ID,
        type: "genericNode",
        position: { x: 300, y: 200 },
        data: {
          type: "APIRequest",
          id: API_REQUEST_NODE_ID,
          description: "Make HTTP requests using URL or cURL commands.",
          display_name: "API Request",
          node: {
            template: {
              _type: "Component",
              // url_input — MessageTextInput: the URL to fetch
              url_input: {
                tool_mode: true,
                trace_as_input: true,
                trace_as_metadata: true,
                load_from_db: false,
                list: false,
                required: false,
                placeholder: "",
                show: true,
                name: "url_input",
                value: "",
                display_name: "URL",
                advanced: false,
                input_types: ["Message"],
                dynamic: false,
                info: "Enter the URL for the request.",
                title_case: false,
                type: "str",
                _input_type: "MessageTextInput",
              },
              // curl_input — MultilineInput: cURL mode (hidden by default)
              curl_input: {
                tool_mode: true,
                trace_as_input: true,
                trace_as_metadata: true,
                load_from_db: false,
                list: false,
                required: false,
                placeholder: "",
                show: false,
                name: "curl_input",
                value: "",
                display_name: "cURL",
                advanced: true,
                dynamic: false,
                info: "Paste a curl command to populate the fields.",
                title_case: false,
                type: "str",
                _input_type: "MultilineInput",
                real_time_refresh: true,
              },
              // method — DropdownInput: HTTP method
              method: {
                tool_mode: false,
                trace_as_metadata: true,
                options: ["GET", "POST", "PATCH", "PUT", "DELETE"],
                combobox: false,
                required: false,
                placeholder: "",
                show: true,
                name: "method",
                value: "GET",
                display_name: "Method",
                advanced: false,
                dynamic: false,
                info: "The HTTP method to use.",
                title_case: false,
                type: "str",
                _input_type: "DropdownInput",
                real_time_refresh: true,
              },
              // mode — TabInput: URL vs cURL mode
              mode: {
                tool_mode: false,
                trace_as_metadata: true,
                options: ["URL", "cURL"],
                required: false,
                placeholder: "",
                show: true,
                name: "mode",
                value: "URL",
                display_name: "Mode",
                advanced: false,
                dynamic: false,
                info: "Enable cURL mode to populate fields from a cURL command.",
                title_case: false,
                type: "tab",
                _input_type: "TabInput",
                real_time_refresh: true,
              },
              // query_params — DataInput (optional, advanced)
              query_params: {
                tool_mode: false,
                trace_as_metadata: true,
                list: false,
                required: false,
                placeholder: "",
                show: true,
                name: "query_params",
                value: {},
                display_name: "Query Parameters",
                advanced: true,
                dynamic: false,
                info: "The query parameters to append to the URL.",
                title_case: false,
                type: "dict",
                _input_type: "DataInput",
              },
              // body — TableInput (optional, advanced)
              body: {
                tool_mode: false,
                trace_as_metadata: true,
                list: false,
                required: false,
                placeholder: "",
                show: true,
                name: "body",
                value: [],
                display_name: "Body",
                advanced: true,
                dynamic: false,
                info: "The body to send with the request as a dictionary.",
                title_case: false,
                type: "table",
                _input_type: "TableInput",
                real_time_refresh: true,
              },
              // headers — TableInput (optional, advanced)
              headers: {
                tool_mode: false,
                trace_as_metadata: true,
                list: false,
                required: false,
                placeholder: "",
                show: true,
                name: "headers",
                value: [{ key: "User-Agent", value: "Langflow/1.0" }],
                display_name: "Headers",
                advanced: true,
                dynamic: false,
                info: "The headers to send with the request",
                title_case: false,
                type: "table",
                _input_type: "TableInput",
                real_time_refresh: true,
              },
              // timeout — IntInput
              timeout: {
                tool_mode: false,
                trace_as_metadata: true,
                list: false,
                required: false,
                placeholder: "",
                show: true,
                name: "timeout",
                value: 30,
                display_name: "Timeout",
                advanced: true,
                dynamic: false,
                info: "The timeout to use for the request.",
                title_case: false,
                type: "int",
                _input_type: "IntInput",
              },
              // follow_redirects — BoolInput (default false for SSRF safety)
              follow_redirects: {
                tool_mode: false,
                trace_as_metadata: true,
                list: false,
                required: false,
                placeholder: "",
                show: true,
                name: "follow_redirects",
                value: false,
                display_name: "Follow Redirects",
                advanced: true,
                dynamic: false,
                info: "Whether to follow HTTP redirects.",
                title_case: false,
                type: "bool",
                _input_type: "BoolInput",
              },
              // save_to_file — BoolInput
              save_to_file: {
                tool_mode: false,
                trace_as_metadata: true,
                list: false,
                required: false,
                placeholder: "",
                show: true,
                name: "save_to_file",
                value: false,
                display_name: "Save to File",
                advanced: true,
                dynamic: false,
                info: "Save the API response to a temporary file",
                title_case: false,
                type: "bool",
                _input_type: "BoolInput",
              },
              // include_httpx_metadata — BoolInput
              include_httpx_metadata: {
                tool_mode: false,
                trace_as_metadata: true,
                list: false,
                required: false,
                placeholder: "",
                show: true,
                name: "include_httpx_metadata",
                value: false,
                display_name: "Include HTTPx Metadata",
                advanced: true,
                dynamic: false,
                info: "Include properties such as headers, status_code, response_headers.",
                title_case: false,
                type: "bool",
                _input_type: "BoolInput",
              },
            },
            description: "Make HTTP requests using URL or cURL commands.",
            icon: "Globe",
            base_classes: ["Data"],
            display_name: "API Request",
            documentation: "https://docs.langflow.org/api-request",
            minimized: false,
            custom_fields: {},
            output_types: [],
            pinned: false,
            conditional_paths: [],
            frozen: false,
            outputs: [
              {
                types: ["Data"],
                selected: "Data",
                name: "data",
                display_name: "API Response",
                method: "make_api_request",
                value: "__UNDEFINED__",
                cache: true,
              },
            ],
            field_order: [
              "url_input",
              "curl_input",
              "method",
              "mode",
              "query_params",
              "body",
              "headers",
              "timeout",
              "follow_redirects",
              "save_to_file",
              "include_httpx_metadata",
            ],
            beta: false,
            legacy: false,
            edited: false,
            metadata: {},
            tool_mode: false,
          },
        },
        selected: false,
        width: 384,
        height: 400,
        measured: { width: 384, height: 400 },
        dragging: false,
      },
    ],
    edges: [],
    viewport: { x: 0, y: 0, zoom: 1 },
  };
}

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
        data: buildFlowData(),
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
