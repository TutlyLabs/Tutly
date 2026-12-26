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
| `maxmemory-policy` | `noeviction` | Queues lose jobs if keys are evicted.                              |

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

## Caching

Coding scores are stored in Redis, because other companies' servers are slow to
answer. Results of our own database are not.

The course charts were cached until their queries were rewritten: in a course
with 1,900 students and 21,000 submissions the slowest now takes about a third
of a second, and every submission would clear the cache. Before caching
something, measure it, and count how often the data changes. Session loading,
feature flags and course lists take one to four indexed queries, so a cache
would only replace one round trip with another.

## Background jobs

Slow work runs after the response, in `packages/api/src/jobs`. To add a job,
create one file with `defineJob(...)`, add it to `registry.ts`, and start it with
`enqueueAndForget(job, input, { key })`.

| Job                           | Does                                                                                     |
| ----------------------------- | ---------------------------------------------------------------------------------------- |
| `users.import`                | Imports users in small steps and reports the rows that failed                            |
| `email.send`                  | Sends one email, at most two per second                                                  |
| `coding-scores.refresh`       | Fetches a new coding score while the old one is still shown                              |
| `chat.notify`                 | Creates in-app notifications for a chat message                                          |
| `engagement.count-past`       | Counts what students earned before points were switched on                               |
| `engagement.daily`            | Closes league weeks, repairs lost acts, deletes old drafts                               |
| `papers.close`                | Hands in for students whose time in a test is over, every minute                         |
| `papers.delete-records`       | Deletes what was noticed during tests, 90 days after them or as the college has set      |
| `papers.mark`                 | Marks a test after it has ended for everybody                                            |
| `papers.tell-late`            | Tells a student whether answers that came after the end count                            |
| `papers.tell-marks`           | Tells everybody who wrote a test that the marks are out                                  |
| `assignments.read-test-names` | Reads the names of visible tests from templates saved before they were kept, every night |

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

## Notifications

Students are told about a **new class**, a **new assignment** and a **published
score**, in the app and on their phone. `announce(db, event)` records what
happened and returns at once; everything else happens in jobs.

- **Who.** Students with an active enrolment in the course and in the course's
  organisation. A score goes only to the student it belongs to. Courses that are
  not published stay silent.
- **Only new things.** Events are recorded when something is created, so existing
  records never notify. A class dated more than a day in the past does not
  either. Each class, assignment and submission is announced once, whatever
  happens to it later. Automatic test results do not count as a published score.
- **Grouped.** Events of one kind in one course are collected until none has
  arrived for two minutes, for at most twenty. An import of forty classes is one
  message, and so is a batch of scores for one student.
- **Videos** are announced when they can be watched.
- **Night.** Phones stay silent from 22:00 to 08:00 India time
  (`PUSH_QUIET_HOURS`, `PUSH_TIMEZONE`). In the morning each person gets one
  summary, spread over fifteen minutes. Messages already read in the app are
  left out.
- **Personal switches** for every event are under Notifications, Settings. An
  event that is off in the app is off on the phone as well.
- **No tables of its own.** `Events.announceToCourseId` marks what still has to be
  announced, `Notification.pushAfter` when a phone may be told, and
  `User.notificationsOff` and `User.phoneOff` hold the personal switches.

### Telling other people

`notifyUsers(db, event, key, messages)` tells a list of people, each with their
own text, once per event and key. Call it from a job. To use a new event, add it
to `SENDABLE_EVENTS` and to `NOTIFICATION_EVENT_LABELS`; it stays off until the
owner turns it on.

### Starting with test people

After the first deploy nobody is told anything. On the super admin page, under
Student notifications:

1. Add the username of a test student who has signed in with the phone app.
2. "Send test" rings that phone at once, also at night, and says what went wrong
   if it did not.
3. For the whole path, enrol the test student in a published test course and add
   a class to it during the day. The message arrives about two minutes later.
4. Turn on "Send to everyone". Whatever was waiting is dropped, so nobody
   receives old messages.

In-app chat notifications do not depend on this.

### Turning notifications off

Super admins have a switch for everything, and one per event, on the super admin
page. Changes apply at once on every server. Waiting messages are dropped, so
turning it on again does not release a backlog. The same switch is the
`FeatureFlag` row with the key `notifications`, or `notifications.<EVENT>`:

```sql
insert into "FeatureFlag" (id, key, enabled, "updatedAt")
values (gen_random_uuid(), 'notifications', false, now())
on conflict (key) do update set enabled = false, "updatedAt" = now();
```

Built but off until someone turns them on: a missed class, and phone messages for
direct messages and mentions.

### Missed classes

Uploading an attendance report, or correcting it, tells the students who were away
as the attendance page counts it. Someone who left early was there.

- Each student is told once per class. A later correction only reaches students
  who turn out to have been away as well.
- The class waits while a name in the report belongs to nobody, for up to twelve
  hours, because it may be a student who was there. Placing the last name starts
  it again.
- Classes held more than seven days ago stay quiet, and so do the import of the
  agent tools and the upload of older apps: they do not keep unknown names.
- "Send recording" is separate. It is sent by hand, stays in the app, and does not
  depend on the switches here.

### Phones

Without credentials nothing is sent to phones and nothing is stored up. The app
works the same.

| Platform | Needs                                                                                                       |
| -------- | ----------------------------------------------------------------------------------------------------------- |
| Android  | `FIREBASE_SERVICE_ACCOUNT_JSON`, and an app built with `google-services.json` of the same project           |
| iOS      | `APNS_KEY`, `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_BUNDLE_ID`; `APNS_ENVIRONMENT=development` for test builds |

Tokens of phones that no longer accept messages are deleted, and signing out
removes the phone's token.

## Running several servers

| State                                     | With several servers                                                           |
| ----------------------------------------- | ------------------------------------------------------------------------------ |
| Rate limits, jobs                         | Shared through Redis. Without Redis each server has its own.                   |
| Sessions, sign-in state                   | In the database and in signed cookies                                          |
| Grouped notifications and pushes          | Claimed in the database, so each is sent once                                  |
| Circuit breakers, loads in progress       | Per server on purpose. The worst case is one extra attempt per server.         |
| Database, storage, Redis and push clients | One set per server. Count database connections before adding servers.          |
| Temporary folders for repository uploads  | Used and removed within one request                                            |
| Import progress without Redis             | Only on the server that runs the import. Use Redis with more than one server.  |
| Test runner                               | **Run one.** On start it takes over every running test, also another runner's. |
| Video worker                              | **Run one.** Two would each report the same stuck video.                       |
