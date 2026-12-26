# Study rooms

A room is a table for up to eight friends of the same college: one timer for all, and
one sees who is there. No camera, no microphone, no list of open rooms.

## Data

A room is a `ChatGroup` of the type `ROOM`, so members, messages and reports work as in
every chat. `Room` has what no other chat has: the link, the time to meet, the timer and
the sound. The procedures of the chat never find such a group; `rooms` is the only way in.

Everybody has an own `FocusSession` inside the room, with its `roomId`. So the todo, the
tracker and the streak work without anything new.

## Who gets in

- By link only, signed in, same college, eight people at most. The last seat is given
  under a lock.
- A link works for 24 hours after the time they meet. A new one replaces it, and the old
  one stays dead. Whoever was taken out stays out (`Room.outIds`).
- Whatever the reason is, a link that does not work says the same words.
- Staff have no way in. What the college sees is a report.

## What friends see

Name, picture, whether somebody focuses or is on a break, and the name of what they
started **in this room** (`roomId`). A timer that ran before says nothing about itself.
Hours are one number for all, never beside a name.

## The host

Whoever made the room, or whoever is there the longest while they are away. It is worked
out each time (`hostOf`) and never stored. The host starts and ends the timer, and takes
people out. After the break nothing starts by itself.

## The chat

Closed while the timer runs, for reading, writing, reactions and deleting. The server
decides that (`requireChat`).

## At night

From 10 pm to 6 am rooms are closed for students under 18 and for those without a
birthday. A college can change it with the module `rooms_at_night`, or switch rooms off
with `rooms`. What was worked until then is kept.

## Reports

About a person, also without a message. The last ten messages are kept with the report,
even when the room is gone, and are forgotten 90 days after the college decided.

`rooms.test.ts` asks every query of the API as every kind of person, before and after a
room is used, and calls every procedure with its ids.
