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

## Cached reads

Only reads that are both expensive and shared are cached, at the moment the
course statistics. Add the middleware after `.input(...)`:

```ts
getPiechartData: protectedProcedure
  .input(schema)
  .use(cacheCourseStatistics)
  .query(...)
```

- **Access is checked on every call**, also when the answer comes from the
  cache. `authorize` is required.
- **Entries are personal by default.** The key holds the organisation, role,
  user and the whole input. `sharedBy` lets people in the same organisation and
  role share an entry, and must name everything about the viewer that the
  result depends on. Users without an organisation never share.
- **Writes drop entries at once.** `COURSE_CHANGES` in
  `packages/api/src/lib/cache-invalidation.ts` maps each mutation to the course
  it changes. A test fails when a new mutation is in neither that list nor the
  list of mutations without an effect. Code that writes outside a procedure
  calls `invalidateCoursesOf`.
- **Entries expire** after five minutes. That is also the longest an answer can
  be out of date if Redis is unreachable at the moment of a write.
- **A crowd causes one load** per server process.
- Results over 1 MB are not stored.

Before caching something new, measure it. Session loading, feature flags and
course lists take one to four indexed queries, so a cache would only replace one
round trip with another. Caching the session would also delay disabling an
account or changing a role.
