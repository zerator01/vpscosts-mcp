# vpscosts-mcp

Read-only, zero-dependency [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server for verified VPS pricing, ongoing renewal audits, hidden IPv4 surcharges, and provider comparisons from [VPSCosts](https://vpscosts.com/).

Speaks newline-delimited MCP JSON-RPC over `stdio`, runs on Node.js 20+, and caches the public live catalog for 15 minutes with strict schema validation.

## Quick Start

Requires Node.js 20 or newer. Run directly from GitHub:

```bash
npx -y github:zerator01/vpscosts-mcp
```

### Claude Desktop / Cursor (`mcp.json`)

```json
{
  "mcpServers": {
    "vpscosts": {
      "command": "npx",
      "args": ["-y", "github:zerator01/vpscosts-mcp"]
    }
  }
}
```

### Codex (`config.toml`)

```toml
[mcp_servers.vpscosts]
command = "npx"
args = ["-y", "github:zerator01/vpscosts-mcp"]
```

## Tools

| Tool | Description | Arguments |
| --- | --- | --- |
| `search_vps_plans` | Find fresh VPS plans ordered by verified ongoing USD/mo (or advertised intro USD/mo when renewal is unverified). | `minRamGb`, `minVcpu`, `minStorageGb`, `maxMonthlyUsd`, `provider`, `flatRenewalOnly`, `ipv4Only`, `limit` (all optional) |
| `compare_vps_providers` | Compare two provider slugs side by side at a minimum RAM tier. | `providerA`, `providerB` (required provider slugs); `minRamGb` (optional) |
| `audit_vps_bill` | Find cheaper verified IPv4 self-managed Linux replacements and calculate 3-year savings. | `vcpu`, `ramGb`, `storageGb`, `monthlyUsd` (required); `flatRenewalOnly`, `limit` (optional) |
| `list_renewal_traps` | List verified renewal price hikes and hidden IPv4 surcharges across providers. | `minHikePct`, `limit` (optional) |

All sizes and prices are numeric (USD per month); flags are booleans; `limit` is an integer from `1` to `100` (default `10`). Full JSON schemas are exposed via `tools/list`. Comparisons calculate total cash paid across billing cycles including setup fees when present. `audit_vps_bill` returns a stateless hash link to [vpscosts.com/audit/](https://vpscosts.com/audit/) with no server-side storage.

## Live Data & Related Tools

- **Public JSON Catalog**: [https://vpscosts.com/api/plans.json](https://vpscosts.com/api/plans.json)
- **Interactive VPS Comparison & Renewal Calculator**: [https://vpscosts.com/](https://vpscosts.com/)
- **Global VPS Datacenter Ping Test**: [https://vpscosts.com/tools/ping-test/](https://vpscosts.com/tools/ping-test/)
- **Research**: [VPS Renewal Price Traps & Hidden IPv4 Study](https://vpscosts.com/research/vps-renewal-price-traps/)

## Try Online on Glama

[![zerator01/vpscosts-mcp MCP server](https://glama.ai/mcp/servers/zerator01/vpscosts-mcp/badges/score.svg)](https://glama.ai/mcp/servers/zerator01/vpscosts-mcp)

View the [vpscosts-mcp listing on Glama](https://glama.ai/mcp/servers/zerator01/vpscosts-mcp) to browse tools, check quality scores, or test the server online before installing with [Glama MCP Inspector](https://glama.ai/mcp/inspector).

## Attribution & License

Catalog base data: [StackRates](https://stackrates.ai/data/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). VPSCosts filters to in-stock VPS plans, normalizes contract terms, supplements provider metadata and overrides, and independently verifies core provider prices (original snapshot: `2026-11-22`). Every tool response preserves full source and attribution metadata.

Software license: [MIT](./LICENSE).
