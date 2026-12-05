---
"web": patch
---

Recover cleanly from a dead session: a stored bearer token the server no longer accepts is dropped so it cannot shadow a valid session cookie, and an `UNAUTHORIZED` API response re-checks the session so an expired one redirects to sign-in instead of leaving the app half signed in.
