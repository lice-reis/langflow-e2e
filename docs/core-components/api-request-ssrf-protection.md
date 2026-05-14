# API Request — SSRF Protection

**File:** `tests/tests-automations/regression/core-components/api-request-ssrf-protection.spec.ts`
**Last validated:** 1.10.x

---

## What this test validates *(required)*

Regression coverage for the SSRF DNS-rebinding fix shipped on Langflow PR #13016
(HackerOne H1-3487714 / PVR0699373). Six scenarios exercise the API Request
component's protection layer against the four classic block classes, a public
positive control, and the `LANGFLOW_SSRF_ALLOWED_HOSTS` happy path.

---

## Tags *(required)*

| Test | Tags | Rationale |
|---|---|---|
| blocks IPv4 loopback | `@release @regression @api @components` | Core security regression — must run before every deploy. |
| blocks cloud metadata endpoint | `@release @regression @api @components` | Same. |
| blocks RFC1918 private network | `@release @regression @api @components` | Same. |
| blocks IPv6 loopback | `@release @regression @api @components` | Same. |
| allows public host (httpbin.org) | `@regression @api @components` | Public-internet dependency; omits `@release` so an httpbin outage cannot block a deploy. |
| allows allowlisted host | `@release @regression @api @components` | Requires `LANGFLOW_SSRF_ALLOWED_HOSTS=localhost,127.0.0.1` (defaulted in start scripts and CI). |

`@stable` intentionally absent until the team validates end-to-end stability.

---

## Step by step *(required)*

Each test:

1. Creates a temporary API key via `POST /api/v1/api_key/`.
2. Imports the fixture flow (`ChatInput → APIRequest → ChatOutput`) via `POST /api/v1/flows/` using the API key.
3. Calls `POST /api/v1/run/{flowId}` with the target URL injected as a tweak on the APIRequest node.
4. Serializes the response body to a string and asserts for or against the `"SSRF Protection"` marker.
5. Cleans up the flow and API key via the respective DELETE endpoints.

---

## Validation criterion *(required)*

The `/api/v1/run/{flowId}` response body is serialized to a string and searched
for the literal substring `"SSRF Protection"`:

- For blocks (tests 1–4): the marker MUST be present.
- For the positive control (test 5) and the allowlist happy path (test 6): the
  marker MUST be absent, and the response MUST contain a domain-specific
  signal (`httpbin.org` for test 5, `"status":"ok"` for test 6).

---

## External dependencies *(required)*

- `src/backend/base/langflow/components/data/api_request.py` — owns the SSRF validation logic; a rename or refactor of the protection layer would break tests 1–4.
- `LANGFLOW_SSRF_ALLOWED_HOSTS` environment variable — required for test 6; set automatically by `scripts/start-langflow-docker.sh`, `scripts/start-langflow-pip.sh`, and CI workflows.
- **`httpbin.org`** (test 5 only). The test fails loudly if httpbin is unreachable — that is intended, not a flake.

---

## What this test does not cover *(optional)*

- DNS rebinding attacks at runtime (requires external DNS manipulation — not automatable in unit/integration CI).
- SSRF via HTTP redirects (redirect-following behavior is a separate attack vector).
- Custom `LANGFLOW_SSRF_BLOCKED_HOSTS` — not yet implemented.

---

## Preconditions *(optional)*

- Langflow running at `PLAYWRIGHT_BASE_URL`.
- `LANGFLOW_SSRF_ALLOWED_HOSTS=localhost,127.0.0.1` set in the Langflow process environment (defaulted in start scripts and CI).
- Outbound HTTPS to `httpbin.org` reachable from the runner (test 5 only).

---

## When to review this test *(optional)*

- The SSRF protection marker string changes from `"SSRF Protection"` to something else.
- The `LANGFLOW_SSRF_ALLOWED_HOSTS` variable is renamed or its parsing logic changes.
- `httpbin.org` becomes unavailable — switch test 5 to a stable equivalent.
- PR #13016 is reverted or its logic is restructured.

---

## Notes *(optional)*

- **Linked references:**
  - Langflow PR: <https://github.com/langflow-ai/langflow/pull/13016>
  - HackerOne report: H1-3487714
  - ServiceNow PVR: PVR0699373
- `@stable` is intentionally absent: added once the team completes one full weekly CI cycle with these tests green.
- Tests 1–4 do not require network access to the blocked addresses — the protection fires before any outbound connection is attempted.
