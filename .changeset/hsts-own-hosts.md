---
"web": patch
---

The HSTS header now sends `includeSubDomains` and `preload` only on our own hosts. A college that points its own domain at us gets a plain `max-age`, so we never force https across the rest of its domain.
