---
"web": patch
---

New passwords are stored with Argon2id, and an account still on the older format is upgraded in place at its next successful sign-in. Everyone keeps their current password; nobody is signed out or asked to reset.
