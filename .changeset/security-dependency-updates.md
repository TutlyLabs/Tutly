---
"web": patch
"api": patch
"tutly": patch
"landing": patch
"@tutly/mcp": patch
"runner-orchestrator": patch
"video-worker": patch
"@tutly/mcp-tools": patch
---

Patch security advisories and update dependencies to their latest releases within the current major.

Upgrades better-auth to 1.6.35 (API keys now come from `@better-auth/api-key`), Next.js to 16.5, simple-git to 4, adm-zip to 0.6, sharp to 0.35 and xlsx to 0.20.3. The git proxy only forwards known smart-HTTP endpoints, and the video worker no longer logs environment-derived values.
