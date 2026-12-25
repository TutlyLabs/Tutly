# Platform runtime

How the app uses Redis, and what happens without it.

## Redis is optional

Set `REDIS_URL` to turn it on. Without it, or while Redis is down, every feature
below keeps working in a reduced form and no request waits for it.

All access goes through `getRedis().run(operation, fallback)` from
`@tutly/redis`:

- `fallback` runs when Redis is not configured, not reachable, or slower than
  250 ms.
- After three failures in a row Redis is skipped for five seconds, so a silent
  server costs a few requests a short wait instead of all of them.
- The first failure is logged, and so is the recovery. Failures in between are
  not.
- Reconnection is automatic.

Put only Redis commands inside `operation`. An error thrown there is treated as
a Redis failure and hidden from the caller.

### Server settings

| Setting            | Value        | Reason                                                             |
| ------------------ | ------------ | ------------------------------------------------------------------ |
| `maxmemory`        | set a limit  | Every key the app writes expires, but a limit keeps the host safe. |
| `maxmemory-policy` | `noeviction` | Queues lose jobs if keys are evicted. A full cache is only a miss. |

Each server process opens one connection for this client.
