---
"web": patch
"video-worker": patch
"runner-orchestrator": patch
---

Every server log line is now JSON with a request id that follows a request from the web app to the workers, plus user and organization ids. Emails, tokens, passwords, request bodies and query arguments are redacted.
