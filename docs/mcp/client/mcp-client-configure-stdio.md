# MCP Client — Stdio Configuration and Direct Execution (Test 1)

**Date:** 2026-04-29
**Scope:** `tests/tests-automations/regression/mcp/client/`
**Checklist items covered:**
- `[ ] Configurar conexão com MCP server externo (stdio)`
- `[ ] Listar tools disponíveis via protocolo MCP`
- `[ ] Executar tool do MCP server e receber resultado no flow`

---

## What this test validates

A user can configure a stdio MCP client connection on the canvas, select an available tool from the server, execute it directly (without an LLM agent), and verify the result in the node's output modal.

---

## Test file

`tests/tests-automations/regression/mcp/client/mcp-client-configure-stdio.spec.ts`

---

## Tags

`@mcp`, `@regression`

---

## Environment dependencies

- `uvx` installed and available on `$PATH`
- `mcp-server-fetch` available via `uvx mcp-server-fetch`
- Internet access to `http://example.com`

---

## Flow under test

```
[MCP Sidebar] → configure stdio server → [MCPTools node on canvas]
                                          ↓ select tool: fetch
                                          ↓ fill url: http://example.com
                                          ↓ run node
                                          ↓ output modal
                                          ↓ assert "Example Domain" in content
```

---

## Step-by-step

| # | Step | Action | Assertion |
|---|------|---------|-----------|
| 1 | Open blank flow | `blank-flow` click | — |
| 2 | Navigate to MCP sidebar | `sidebar-nav-mcp` click | — |
| 3 | Verify empty state | — | `add-mcp-server-button-sidebar` visible |
| 4 | Open add server modal | `add-mcp-server-button-sidebar` click | `add-mcp-server-button` visible |
| 5 | Select stdio tab | `stdio-tab` click | — |
| 6 | Fill server name | `stdio-name-input` fill (unique name) | — |
| 7 | Fill command | `stdio-command-input` fill: `uvx mcp-server-fetch` | — |
| 8 | Save server | `add-mcp-server-button` click | server name visible in sidebar (`display-name`) |
| 9 | Add to canvas | `add-component-button-{serverName}` click | MCPTools node appears on canvas |
| 10 | Select tool | `dropdown_str_tool` click → `fetch-option` click | dropdown shows `fetch` selected |
| 11 | Fill URL input | dynamic `url` input fill: `http://example.com` | — |
| 12 | Run node | `button_run_mcp tools` click | execution completes (button disappears) |
| 13 | Open output modal | `[data-testid^="output-inspection-response-"]` click | modal visible |
| 14 | Verify result | — | modal content contains `"Example Domain"` |

---

## Testids (verified in Langflow source)

| Testid | Source file |
|--------|-------------|
| `sidebar-nav-mcp` | `flowSidebarComponent/components/__tests__/sidebarSegmentedNav.test.tsx` |
| `add-mcp-server-button-sidebar` | `McpSidebarGroup.tsx:54` |
| `stdio-tab` | `addMcpServerModal/index.tsx:344` |
| `stdio-name-input` | `addMcpServerModal/index.tsx:393` |
| `stdio-command-input` | `addMcpServerModal/index.tsx:405` |
| `add-mcp-server-button` | `addMcpServerModal/index.tsx:500` |
| `display-name` | `sidebarDraggableComponent.tsx:176` |
| `add-component-button-{name}` | `sidebarDraggableComponent.tsx:204` |
| `dropdown_str_tool` | `mcp-server-tab.spec.ts:282` (Langflow tests) |
| `button_run_mcp tools` | `NodeStatus/index.tsx:523` (pattern: `button_run_` + display_name lowercased) |
| `output-inspection-response-*` | `NodeOutputfield/index.tsx:82` (prefix match) |

---

## Cleanup

- Delete the created MCP server via `draggable-component-menu-delete` + confirm deletion modal
- `cleanAllFlows` on afterEach

---

## Validation criterion

Test passes when:
1. MCP server is saved and appears in the sidebar
2. `fetch` tool is selectable in `dropdown_str_tool`
3. After running the node, the output modal contains text from `http://example.com` (e.g., `"Example Domain"`)

Test fails if:
- `uvx mcp-server-fetch` is not available → `dropdown_str_tool` stays disabled
- Network is unavailable → output contains error, not `"Example Domain"`

---

## External dependencies

- `uvx` binary on `$PATH`
- `mcp-server-fetch` package (installed on first `uvx` run)
- Internet access to `http://example.com`
- No LLM API key required

---

## Out of scope (covered in Test 2)

- LLM agent using MCP tools
- Multi-turn conversation with tool calls
