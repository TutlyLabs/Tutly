# Engagement

What the engagement features share.

## Switching a feature on

The keys are in `ENGAGEMENT_FEATURES` (`@tutly/utils/engagement`). All are off.

1. A super admin calls `features.release({ feature, enabled: true })`. This only
   makes the feature available.
2. Course staff call `features.set({ feature, courseId, on: true })`. An
   organisation's admin calls it without `courseId` for all of its courses.

Switching a course off does not take it out of an organisation that is on.
`features.release({ feature, enabled: false })` stops a feature everywhere.

The UI asks `features.mine`, the server `isFeatureOn`. Do not use
`featureFlags.isEnabled` for these keys: it does not know about courses.

## What may count

**What can be faked feeds the streak, never the league.** A streak only compares
people with themselves. Points need something the server has checked: attendance,
a hand-in, a mark, or text that was really typed.

## Writing a procedure

Start from `lib/engagement/procedures.ts`:

| Builder           | Takes      | Checks                                     |
| ----------------- | ---------- | ------------------------------------------ |
| `courseProcedure` | `courseId` | role, course access, feature               |
| `classProcedure`  | `classId`  | the same for the class's course            |
| `memberProcedure` | nothing    | role, and the feature in any of my courses |

`memberProcedure` adds `ctx.courseIds`. When a handler loads a record by id, it
must check that the record's course is in that list.

## Acts

`recordAct(db, act)` says that something changed. Call it after the write is
committed. It returns at once and never throws.

An act names a record, never a reward. The handler reads the record again and
works out what follows, so an act may arrive twice, late or out of order. `at`
is when it happened and decides which day it counts for.

When `engagement.points` comes on, a background job adds what students earned
before, dated on the days it happened. It works in short steps with pauses, so it
can start at any time of day. Everything else here builds on points, so switch
them on first.

## Awards

`PointEvent` holds engagement points, `Point` holds marks. Nothing that grades,
reports or issues certificates may read `PointEvent`.

One award is one student, one kind and one item (`refId`):

| Kind                                         | `refId`       |
| -------------------------------------------- | ------------- |
| `CLASS_ATTENDED`                             | class id      |
| `ASSIGNMENT_SUBMITTED`, `ASSIGNMENT_QUALITY` | assignment id |
| `STUDY`, `COMEBACK`                          | day           |
| `STAFF_ADJUSTMENT`                           | a new id      |

Rows are never changed. To correct an award, `settle` adds the next `revision`
with the difference.

An award counts for the day the thing happened, however late it was recorded:
the day of the class, or the day the work was handed in. A mark counts for the
day it was given, or for the day of the hand-in when it took more than two weeks.
Points that are taken back go off the day that had them. So a pile of old
attendance changes totals and streaks, but no current week.

`basis` says what the value rests on, such as `LATE` or `0.700`. While the basis
is the same the stored value stays, even if the value in `POINTS` has changed
since. A new basis adds a correction.

The first five hand-ins of a day earn points. Where points are on, starter code
that was not changed is refused, so nobody spends their only attempt on it.
Handing in counts in full without a due date and before it is marked. A due date
that is set or moved later never takes points away.

Write awards only through `settle`, inside `withStudents`. That lock is what
makes limits such as "five days a week" hold when several acts arrive at once.

What a student has earned is the sum of their rows. Anything that follows from
points belongs in `afterEarning`, which runs after every act that changed some.

## Study

`StudyDay` keeps the seconds of a day by the evidence behind them:

| Column       | Evidence                                                       |
| ------------ | -------------------------------------------------------------- |
| `writtenSec` | notes and code that the server compared with what it had       |
| `openSec`    | a class page that was open and in use; never call this watched |
| `focusSec`   | the focus timer ran while a page of Tutly was in view          |

- No column grows faster than the server's own clock, so two tabs count once.
- Ten minutes make the day active. Typed text counts for ten minutes a day and
  then earns `POINTS.studyDayWritten`, on at most five days a week.
- Ten minutes with a class open also make the day active, but earn nothing. This
  holds for every kind of recording.
- Focus time makes a day active too, but never leads to points or a bonus, because
  a timer is easy to fake. `isProvenStudy` leaves it out. It is not added to
  `openSec`: the timer may run beside an open class.
- An open class can earn `POINTS.studyDayClassOpen`, once per class for good,
  when `VideoProgress` has enough open time and enough own notes. The basis is
  then `CLASS_OPEN:<class id>`. `engagement.classOpenPoints` switches this off.
- Ask `countedCourseOf` before reading what a note was before, so that saving
  costs nothing more while points are off.
- Copied text is not writing. `ownCharacters` drops large and sudden inserts and
  everything that also stands in the assignments or in earlier notes.

## Active days and streaks

`activeDaysOf` reads a student's active days from attendance, submissions and
study time. They are not stored, so a record that arrives late repairs its day
and the streak.

A streak ends when a week closes below the pace. Holidays, days outside a course
and finished weeks without a class in any of the student's courses do not count
against it.

## Playground drafts

`drafts.save` keeps code that has not been handed in, whether or not engagement
is switched on. Each save names the version it was edited from, so an old tab
cannot overwrite newer work. Later saves with real changes count as study; the
first does not, because it is mostly starter code.

## Leagues

- One league per college and week. A student joins with the first points of the
  week. A group that outgrows 30 people splits into a stronger and a weaker half.
- Points are read live. Only `closeWeeks` stores a result, and it counts only what
  was recorded within 15 minutes after the week, however late it runs. Running it
  again is safe.
- A college sees its league after two weeks in a row with ten or more players.
  Until then it runs unseen, and `league.current` answers `NOT_OPEN`.
- Until the finished week can be closed, it is still the one shown.
- Fewer than five players see their own points only. From ten, the top places move
  up. Nobody moves down. Tiers start again in January and July.
- `WAYS_TO_EARN` says what counts at once. Do not promise attendance: it is often
  uploaded after the week is over.
- A nickname hides the account. Never return a user id beside one. Staff can take
  one away with `engagement.removeNickname`; the student then gets a neutral one,
  because the real name would show who it was.
- Mentor groups and the course board count the points of that course only.

## Badges

- `BADGES` (`@tutly/utils/engagement`) lists them with their words. `tallyBadges`
  decides from records: marks by people, runs of our own test runner, hand-ins,
  active days, closed league weeks and certificates. Nothing a browser reports.
- **A badge that was earned stays.** `Profile.badges` keeps it, so it does not go
  when a course gets another assignment or work is removed.
- Only what is possible is offered. Without due dates, tests or second attempts in
  a course, nobody sees the badges that need them.
- `isSeen` is false for a badge of the last seven days until `markBadgesSeen`. The
  newest one moves once on the page, and older ones simply stand there.
- A level is all points ever earned. Every level takes ten points more.

## Days and weeks

Days are India days, written as `YYYY-MM-DD`. A week is named after its Monday.
Use `dayKeyOf` and `weekKeyOf` rather than `Date` methods, which follow the time
zone of the server or the browser.

## Classes

`classPage` works without a feature flag.

- A `VideoProgress` row means that the student opened the class page, even with
  `positionSec: 0`. Never create one for a student who has not.
- `completedAt` can be the student's own word, because most videos are embeds
  that report nothing. Points, badges and certificates must not read it, and
  screens say "marked as done", not "watched".
- The next class for a student is the first one that can be watched after the
  last one they attended, opened or handed in work for. `classesCtes` in
  `lib/classroom/classes.ts` is the only place that decides it.
- `watchedRanges` is what the player proved: the parts that were played, no
  faster than double speed by the server's own clock. It stays `null` for embeds
  and for a video that was only opened. Read it with `parseRanges`.

## Deleting

- Deleting a course or a class keeps the points earned there.
- Deleting a student removes their engagement data.
