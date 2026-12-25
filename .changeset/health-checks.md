---
"web": minor
"video-worker": patch
"runner-orchestrator": patch
---

Add separate liveness and readiness checks to the web app and both workers, and finish open requests and running jobs before stopping. The video worker image starts again.
