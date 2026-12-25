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

## Rate limits

Limits follow the account, because a whole college can share one address. Limits
per address exist only to stop floods. Each limit allows its full amount at once
and then refills evenly.

| What                                | Limit                  | Counted per         |
| ----------------------------------- | ---------------------- | ------------------- |
| Any API procedure                   | 600 per minute         | user                |
| Any API procedure, signed out       | 6,000 per minute       | address             |
| Sign-in                             | 10 per 5 minutes       | account and address |
| Sign-in                             | 50 per 15 minutes      | account             |
| Sign-in                             | 1,200 per 5 minutes    | address             |
| Password reset email                | 3 per 15 minutes       | account             |
| Uploads, AI, search, code execution | see `PROCEDURE_LIMITS` | user                |

- Procedure limits live in `packages/api/src/lib/rate-limit.ts`, sign-in limits
  in `packages/auth/src/rate-limit.ts`.
- A batched request is charged once per call inside it.
- A refused call returns 429 with the wait in the message, in
  `error.data.retryAfterSeconds`, and in the `Retry-After` header when the
  response is not streamed.
- Counters live in Redis and are shared by every server process. Without Redis
  each process counts on its own.
- The caller's address comes from `resolveClientIp`, which ignores anything the
  caller could have added to the forwarding headers.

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

## Background jobs

Slow work runs after the response, in `packages/api/src/jobs`. To add a job,
create one file with `defineJob(...)`, add it to `registry.ts`, and start it with
`enqueueAndForget(job, input, { key })`.

| Job                     | Does                                                          |
| ----------------------- | ------------------------------------------------------------- |
| `users.import`          | Imports users in small steps and reports the rows that failed |
| `email.send`            | Sends one email, at most two per second                       |
| `coding-scores.refresh` | Fetches a new coding score while the old one is still shown   |
| `chat.notify`           | Creates in-app notifications for a chat message               |

- **Where jobs run.** Every web server process also runs a worker, so there is
  nothing extra to deploy. To move the work away from request traffic, start a
  second container from the same image that gets no web traffic, and set
  `JOBS_WORKER=off` on the first one.
- **Without a worker.** When there is no Redis, or no worker has reported in the
  last 45 seconds, the job runs in the process that started it, one at a time.
  Jobs that wait there are lost when the process stops.
- **A job can run more than once,** after an error or when a server stops half
  way. Make every write safe to repeat. Throw `PermanentJobError` when trying
  again cannot help.
- **Retries** wait 10, 20, 40 and 80 seconds by default.
- **The same key** means the same job. Use one whenever a double click or a
  retry could start the work twice.
- **Secrets.** Set `sensitive: true` when the input holds a password, a link or a
  token. It is then encrypted in Redis with a key derived from
  `BETTER_AUTH_SECRET`.
- **History** is kept for a day, and for a week after a failure, with at most
  1,000 jobs each.
- **Repeating jobs** set `repeat: { pattern: "0 2 * * *", timezone:
"Asia/Kolkata" }`. Without Redis each process keeps its own timers.
- **Long jobs** handle one page and then queue themselves again with the position
  in the input. Put the day and the position in the key as well. A retry then
  repeats one page only. Never wait for the next page inside a job.
- **Shutdown.** The worker finishes what it can while the server drains. A job
  that is cut off, also by a hard kill, is taken over by another worker after
  about half a minute and runs again from the start. That is why every job must
  be safe to run twice. After the third time it counts as failed.

Two things already have their own queue and stay there: video processing and test
runs. Reports are not queued, because they take well under a second.

## Running several servers

| State                                     | With several servers                                                           |
| ----------------------------------------- | ------------------------------------------------------------------------------ |
| Rate limits, cache, jobs                  | Shared through Redis. Without Redis each server has its own.                   |
| Sessions, sign-in state                   | In the database and in signed cookies                                          |
| Circuit breakers, loads in progress       | Per server on purpose. The worst case is one extra attempt per server.         |
| Database, storage, Redis and push clients | One set per server. Count database connections before adding servers.          |
| Temporary folders for repository uploads  | Used and removed within one request                                            |
| Import progress without Redis             | Only on the server that runs the import. Use Redis with more than one server.  |
| Test runner                               | **Run one.** On start it takes over every running test, also another runner's. |
| Video worker                              | **Run one.** Two would each report the same stuck video.                       |
