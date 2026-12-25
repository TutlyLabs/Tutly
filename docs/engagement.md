# Engagement

Points, streaks, leagues and the class page share the pieces below.
Every feature is off until someone switches it on.

## Points are not marks

`PointEvent` holds engagement points. `Point` holds marks. Nothing that grades,
reports or issues certificates may read `PointEvent`.

## Switching a feature on

The keys are in `ENGAGEMENT_FEATURES` (`@tutly/utils/engagement`).

1. A super admin calls `features.release({ feature, enabled: true })`. This only
   makes the feature available.
2. Course staff call `features.set` with a `courseId`, or an organisation's
   admin calls it without one, with `on`, `off` or `default`.

`off` always wins, so an organisation can stop a feature a course switched on,
and a course can opt out of one its organisation switched on.
`features.release({ enabled: false })` stops a feature everywhere at once.

The UI asks `features.mine` or `features.forCourse`. Do not use
`featureFlags.isEnabled` for these keys: it does not know about courses.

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

`recordAct(db, act)` tells the engagement code that something changed. Call it
after the write is committed. It returns at once and never throws.

An act names a record, never a reward. The handler reads the record again and
works out what the student should have, so an act may arrive twice, late or out
of order. `at` is when the act happened and decides which day it counts for.

`feature.switchedOn` means a feature may have come on. The handler can then add
what students earned before, dated on the days it happened.

## Awards

One award is one student, one kind and one item (`refId`):

| Kind                                         | `refId`       |
| -------------------------------------------- | ------------- |
| `CLASS_ATTENDED`, `CLASS_CAUGHT_UP`          | class id      |
| `ASSIGNMENT_SUBMITTED`, `ASSIGNMENT_QUALITY` | assignment id |
| `STUDY`, `COMEBACK`                          | day           |
| `ANSWER_ACCEPTED`                            | doubt id      |
| `STAFF_ADJUSTMENT`                           | a new id      |

Rows are never changed. To correct an award, add the next `revision` with the
difference, dated today. A finished week therefore keeps its result, and two
requests correcting the same award at once cannot both succeed.

`basis` says what the value rests on, such as `LATE` or `7/10`. While the basis
is the same the stored value stays, even if the value in `POINTS` has changed
since. A new basis adds a correction.

## Badges

`BadgeAward` is one badge of one student in one scope: once, per course or per
term. `BadgeEvidence` is each thing it rests on.

- To count something, insert its evidence, then set `count` and `step` from the
  evidence that is not taken back. The pair of award and `refId` is unique, so
  doing it again changes nothing. Rules that count days or weeks add one row of
  evidence per step instead of one per day.
- Step 0 is progress. `earnedAt` is set at step 1.
- `count` and `step` go down only when evidence is taken back. A later, worse
  mark changes nothing.
- To take something back, set `revokedAt`, the reason and who did it, and clear
  `slotKey`. Never delete the row: it is what stops the rule from counting the
  same thing again, and the student can read the reason.
- For badges given by hand, use a new id as `refId` and put the limit in
  `slotKey`, such as one pick per assignment and mentor. The database then
  enforces it, and taking a badge back frees the slot.
- `facts` are copies for the back of the badge. Do not put marks in them.

Badges earn no points. A look is kept once unlocked, unless `expiresAt` says it
was only for a while.

## Days and weeks

Days are India days, stored as `YYYY-MM-DD`. A week is named after its Monday.
Use `dayKeyOf` and `weekKeyOf` rather than `Date` methods, which follow the
server's or the browser's time zone.

## Watched time

`VideoProgress.watchedSec`, `watchedRanges` and `completedAt` say how much of a
video was seen, counting each part once. Only the class page code writes them.
In one report `watchedSec` may grow by at most twice the server time since the
last one, which allows double speed.

Catching up compares `watchedSec` with `Video.duration`, or with the length of
the live class. Never use `durationSec`, which the browser sends. Without either
length there is no award.

## Deleting

- Deleting a course or a class keeps points, class questions and certificates.
- Deleting a student removes their engagement data, except an issued
  certificate, which carries its own copy of the names.
- An empty `Holidays.organizationId` means every college, so deleting a college
  or course deletes its holidays instead of clearing the column.

## Kept out of `Class` and `Video`

Existing queries send nearly whole `Class` and `Video` rows to students. Put
anything they should not see elsewhere: the attendance code is in
`ClassLiveSession`, and chapters waiting for approval are in `VideoTranscript`.
