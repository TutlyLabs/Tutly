---
"web": patch
---

Production now refuses to start without a real `BETTER_AUTH_SECRET` or `DATABASE_URL`, naming the variable at fault in the log. Object storage turns off with a clear error when its keys are missing, instead of falling back to a placeholder credential.
