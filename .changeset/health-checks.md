---
"web": minor
"video-worker": patch
"runner-orchestrator": patch
---

Add separate liveness and readiness checks to the web app and both workers, and finish open requests and running jobs before stopping. The video worker image starts again. A browser still on the previous version reloads after a release instead of failing to load files.
