---
"runner-orchestrator": patch
---

Harden the test runner: hard per-job deadline with self-restart, work dir moved out of /tmp with a health watchdog, browser image re-pulled if removed, lower CPU priority for test containers, and timed-out `docker run` processes are killed.
