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

Two people can report each other when they were in a room at the same time, also after one
of them left or was taken out, for 30 days. When somebody goes, an entry in the chat that
no page shows keeps from when to when they were there (`lib/rooms/stays.ts`). `rooms.past`
lists the rooms a person is no longer in, found by `Room.goneIds`, and `rooms.met` the
people there. To everybody else such a room does not exist. "Report" stands in the message
somebody sees right after they were taken out, and in their list of rooms.

## The pages

`/rooms` is the list, `/rooms/room?id=…` one room, and `/r/<key>` the link that is sent. The
page of the link says nothing about the room; who is signed in goes on to
`/rooms/shared?key=…`, where the name and the friends are.

Opening a room is sitting down. The seat is kept on the device (`lib/rooms/seat.ts`), so it
holds on every page and after a reload, until somebody leaves. `RoomProvider` starts the
own timer once for each round, for the thing chosen in the room. After that the own timer
is the usual one: it runs without a connection, and pausing it is a break of one's own.

## Live

An open page keeps one request open (`/api/rooms/live`). It only says "ask again", for the
room or for the chat, so what a person may see is decided in one place. News goes to all
servers over Redis (`createChannel`); without Redis it stays in the process, which is
enough for one server. After a lost connection every page asks for everything.

Being connected is what shows the others that somebody is there. Each server renews the
seats of all its open pages with one statement a minute. A seat counts as empty after two
and a half minutes, or as long as the own timer runs. A page connects again every 15
minutes, which checks its session again, and at once when its server stops. One person has
at most five lines open on a server; the oldest gives way.

What it costs, counted in `rooms-live.test.ts`:

|                    | Reads             | Writes |
| ------------------ | ----------------- | ------ |
| A look at the room | 7                 | 0      |
| A look at the chat | 5                 | 0      |
| Connecting again   | 3 and the session | 1      |
| A message          | 3                 | 1      |

A full room of eight with two rounds in an hour, a few people who come and go, and twenty
messages needs about 2,700 small reads and 140 writes, most of them messages and own
timers. The seats add 60 writes an hour for a whole server, however many rooms there are.

`rooms.test.ts` asks every query of the API as every kind of person, before and after a
room is used, and calls every procedure with its ids.
