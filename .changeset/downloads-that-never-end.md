---
"runner-orchestrator": patch
---

A run is over when its tests are done. It used to wait for every download of the page, and some never end, so a run could take a minute longer or end as an error.
