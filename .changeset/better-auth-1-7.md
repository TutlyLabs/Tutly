---
"web": patch
---

Upgrade better-auth to 1.7.29. The MCP OAuth server now runs on `@better-auth/mcp` (built on `@better-auth/oauth-provider`), with a consent page at `/oauth/consent`. Existing MCP client registrations need to be recreated.
