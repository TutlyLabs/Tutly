---
"runner-orchestrator": minor
---

Add an opt-in `RUNNER_MODE=jest` autoeval runtime (node + happy-dom in the `tutly-jest-runner` image) alongside the default browser runner.

`RUNNER_MODE` defaults to `browser`, so existing deployments keep running the Sandpack-in-Chromium runner with the same image, limits and recovery behavior. Setting `RUNNER_MODE=jest` switches to the lighter Jest image (512 MB default), which shares the deadline, CPU, image-check and retry handling. `/health` now reports the active mode, and the jest image is published from the same release tag in a separate job.
