# EAA, BFSG & WCAG 2.2 Accessibility Auditor MCP Server

[![eaa-wcag-auditor-mcp MCP server](https://glama.ai/mcp/servers/aliuynk/eaa-wcag-auditor-mcp/badges/score.svg)](https://glama.ai/mcp/servers/aliuynk/eaa-wcag-auditor-mcp)

**Official MCP Registry:** `io.github.aliuynk/eaa-wcag-auditor-mcp`

Zero-dependency **Model Context Protocol (MCP)** stdio server for auditing HTML storefronts and calculating nearest WCAG 2.2 AA/AAA contrast HEX colors directly inside VS Code, Copilot, Cursor, and Claude Desktop.

- **Chrome Web Store Extension (`AccessiAudit`):** https://chromewebstore.google.com/detail/accessiaudit-wcag-22-eaa/aenkalllhmcjdjofklbahkkpfafajdoo
- **Shopify & WooCommerce BFSG Checklist:** https://aliuynk.github.io/accessiaudit/bfsg-shopify-checklist.html
- **White-Label Agency PDF Pro ($19 Once):** https://tomris.gumroad.com/l/mhcxrp
- **24h Done-For-You Store Fix ($95 Flat):** https://tomris.gumroad.com/l/cprhm

## Quick Install (`npx`)

```json
{
  "mcpServers": {
    "eaa-wcag-auditor": {
      "command": "npx",
      "args": ["-y", "github:aliuynk/eaa-wcag-auditor-mcp"]
    }
  }
}
```
