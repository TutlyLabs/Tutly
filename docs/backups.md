# Checking that backups restore

A backup counts only once it has been restored. `ops/backup/verify-restore.sh <dump>` restores a dump into a new Postgres container with no network, checks it, and removes the container. It has no option for a database address, so it cannot touch a real one.

It fails when:

- the dump is empty, truncated, or does not restore without errors;
- an index or constraint is not valid;
- a required table is missing or empty, or lost more than 20% of its rows since the last good run;
- the newest row is older than 48 hours.

It prints row counts and ages only, never data.

`ops/backup/verify-latest.sh` downloads the newest dump from S3-compatible storage and runs the same check. Give it a read-only key.

Run `verify-restore.sh --help` for all settings. Set `HEARTBEAT_URL` to a monitoring service that alerts when a ping is late, so a check that stops running is noticed too.

`ops/backup/test.sh` exercises both scripts with synthetic data.
