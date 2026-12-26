---
"runner-orchestrator": minor
"web": minor
---

Hidden tests run on their own now, after the visible ones and without a network. Only assignments with hidden tests take longer for it. The runner no longer needs a folder on the server: `WORK_DIR` and `WORK_DIR_HOST` can go. Update the orchestrator and the browser image together.
