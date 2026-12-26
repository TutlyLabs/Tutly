# Own courses

A student pastes videos, and they become a course: classes, notes, and the place
where one stopped. It is a `Course` with `isPersonal`, so the player, the class
page, notes and bookmarks work as in every course.

## Who sees it

Only the student who made it. It is not part of the college: not in a list, a
number, a search or a report, for nobody. There is no `EnrolledUsers` row, so
everything that starts from who is enrolled leaves it out by itself.

- Every rule about "may this person do that here" goes through
  `canManageCourse` or `requireCourseReadAccess` in `lib/authorization.ts`. The
  first one needs `isPersonal`, so a query that forgets to load it does not
  compile. Take `courseAccessSelect`.
- A query that lists courses, classes or videos without looking at who is
  enrolled needs `isPersonal: false`.
- `own-course-privacy.test.ts` calls every query of the API as every kind of
  person, before and after somebody makes such a course, and compares. Then it
  calls every procedure with the ids of that course. A new procedure is checked
  without a change to the test, unless it needs an input the test does not know.
- What needs somebody else, such as a question, takes `requireSharedClassAccess`.
  The test lets the owner write everything the API allows before it compares.

The student changes it with `ownCourses`, never with the procedures for staff.

## What it does not do

Nothing is earned with it: no points, no streak, no badge. The videos are chosen by
the student and most of them are not ours to judge.

## Videos

Links to YouTube and Drive, nothing else. Name and channel come from the public
description of a link (`lib/classroom/look-up.ts`). The length of a video is known
once its owner has played it.

Classes stand in the order of `createdAt`, as in every course. Another order writes
new values.

## Sharing

`Course.shareKey` opens the classes for everybody who has the link, with the first name
of the student. Somebody who takes it gets a copy at zero. Later changes do not reach
the copy.

## On the daily list

`perWeek` says how many classes a week. The next one stands on the daily list until the
week has as many, one a day. A missed week is no debt. Without `perWeek` the course is
not on the list.
