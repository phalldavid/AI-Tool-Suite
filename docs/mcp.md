# David Render Studio MCP server

Lets an AI assistant (Claude Desktop, Claude Code, Cursor) use the app's looks and prompts and
render on your own Kie.ai key. No packages to install.

Build: `npm run mcp:build` (makes `dist/mcp/david-render-mcp.mjs`).

Add to your assistant (example for Claude Desktop `claude_desktop_config.json`):

```json
{ "mcpServers": { "david-render-studio": {
  "command": "node",
  "args": ["D:/path/to/AI-Tool-Suite/dist/mcp/david-render-mcp.mjs"],
  "env": { "KIE_API_KEY": "your key", "DRS_OUT_DIR": "D:/Renders" }
} } }
```

Tools: `list_presets`, `list_models`, `compose_prompt`, `estimate_cost`, `check_credits`, `render`.
All prices are shown in credits and USD. `render` spends nothing until called with `confirm: true`;
without it, it returns the price and the prompt. Results are saved to `DRS_OUT_DIR`.
