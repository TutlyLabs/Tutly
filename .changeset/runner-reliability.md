---
"runner-orchestrator": patch
---

Make test runs self-healing: the runner now picks up any queued run from the database, retries web calls, and retries interrupted runs once instead of failing them.
