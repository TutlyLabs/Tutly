# Planner

What students plan for themselves.

## Who sees it

Only the owner. `routers/planner.ts` refuses an admin who is signed in as the
student, API keys and connected apps. Do not read `Todo`, `Tracker`,
`TrackerEntry` or `FocusSession` in any other router, report, search or job, not even as a number.
The only exception is `planner.shared`: the list of a tracker behind a link, with a
first name and without anything that was done.

## Todos

- **The device writes first.** It makes the id, shows the change at once, keeps it
  and sends it when it can. Adding never waits for the server.
- **Fields are merged one by one.** `stamps` holds when each field was changed,
  and the later change wins. So the order in which devices send does not matter,
  and sending twice does no harm. Send only the fields that were changed.
- **Clocks are corrected.** A device sends its time now (`sentAt`), and the server
  shifts the times of the changes by the difference. Nothing comes from the
  future.
- **`revision` counts the changes of one student.** A device sends its `cursor`
  back and gets what is newer. With `isAll` it forgets everything else, except
  what it has not sent yet.
- Deleted todos are kept for 60 days, so that every device hears of it.

| Field      | Means                                                                  |
| ---------- | ---------------------------------------------------------------------- |
| `day`      | when I do it. Empty is "Later"                                         |
| `time`     | the time of that day, India time                                       |
| `due`      | when it has to be done                                                 |
| `parentId` | it is a step of another todo                                           |
| `repeat`   | see `nextDay` in `@tutly/utils/planner`. The device makes the next one |

## Trackers

| `kind`   | For                                 | A day is done when     |
| -------- | ----------------------------------- | ---------------------- |
| `LIST`   | problems, chapters: `items` to tick | `perDay` items, if set |
| `AMOUNT` | minutes, pages                      | `perDay` of the unit   |
| `DAILY`  | every day, yes or no                | ticked                 |

What was done are rows of `TrackerEntry`, never a number that is counted up. So two
devices and the timer can add at once. A tick has the id `<tracker>:<item>`, a yes
`<tracker>:<day>`, and everything else an id of its own.

Todos, trackers, entries and focus sessions go through the same sync (`lib/planner/tables.ts`).

A shared tracker is copied when somebody takes it. Later changes do not reach the
copy.

## Focus

A `FocusSession` is a start, an end and a length. What is on the screen follows from
these and the time now (`lib/focus/timer.ts` of the web app), so a reload, another
tab and another device show the same timer, also without a connection.

- There is one timer: the last session that was started and is not closed. Starting
  another one ends it.
- A pause moves `endsAt`. `lengthSec` is the work without pauses, and the minutes
  that count.
- The break begins by itself, the next session never does.
- `settle` runs whenever something ends, on every device, after asking the server for
  news: another device may have ended the session earlier. It adds the minutes to the
  tracker as an entry with the id `<tracker>:focus:<session>`, so they count once.
- `planner.focusOpen` is called once a minute while a page is in view. The server
  measures the time between two calls. See "Study" in `engagement.md`.
- Sounds are calculated in a worker (`lib/focus/sounds.ts`). They are the same on
  every device, and nothing has to be downloaded or licensed.

## The picture of the week

On Sunday from 6 pm the home shows a card of the week (`lib/week` of the web app), and
only when something was finished. It is drawn on a canvas in the browser, so the
picture on the page is the one that is shared, and the server does no work for it.

`planner.weekCard` decides who may be named: below 18, or without a birth date, it
sends neither a name nor a picture nor a link to a page. Do not fill these in from the
session.

A todo without steps is never offered for the card, because it may be private. The
link of a tracker is made when the student saves or shares the card.

## Course work

`planner.courseWork` reads the courses each time. Nothing is copied, so it cannot
be out of date. It is short on purpose: one class of a course, a few assignments,
and what has a date.

A student can plan a piece of course work. Then there is a `Todo` with the id
`class:<id>` or `assignment:<id>` that holds only the day and the place. Its name
and whether it is done always come from the course.

A class is done when the student attended it, marked it as done, or had it open
for ten minutes. Most videos report nothing more. No points follow from it.

## On the device

`lib/planner` of the web app. `store.ts` keeps what the server knows and, apart
from it, what has not been sent. A page shows both together, so a change is there
before `change` returns.

It is stored in `localStorage`: that is written before the next line runs, so a tab
that is closed right after "Enter" loses nothing, and other tabs hear of it. Signing
out sends what is waiting and removes the rest.

`entries.ts` decides what stands on which day, `edits.ts` what a tick or a move
changes. Both are plain functions without a clock of their own.

A repeat has one open todo at a time. Ticking it makes the next one, with an id that
every device makes the same (`<id>~<day>`), so ticking on two devices makes one.

## Opening it without a connection

In a browser, `public/offline-home.js` keeps the page of `/dashboard` and its files.
It is registered for this address only, asks the network first, and holds nothing
personal. After a change of its rules, count `CACHE` up.

Who is signed in is remembered by `lib/auth/offline-session.ts` and only used while the
server cannot be reached. A "no" from the server always counts.
