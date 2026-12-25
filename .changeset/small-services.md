---
"api": patch
"web": patch
---

Add liveness and readiness checks, JSON request logs with a request id, and a clean shutdown to the API. Web images built without a version still make browsers on the previous release reload.
