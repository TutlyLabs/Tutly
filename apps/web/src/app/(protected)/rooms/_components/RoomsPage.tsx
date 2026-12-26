"use client";

import { useState } from "react";
import Link from "next/link";
import { Flag, Plus } from "lucide-react";

import { useAuthSession } from "@/components/auth/ProtectedShell";
import type { Reported } from "@/components/rooms/Report";
import { ReportFromRoom } from "@/components/rooms/Report";
import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { useNow } from "@/lib/planner/use-now";
import { roomHref } from "@/lib/rooms/hrefs";
import { firstName, hereWords, meetWords } from "@/lib/rooms/words";
import { onDay, timeOfDay } from "@/lib/when";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/load-error";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { Skeleton } from "@tutly/ui/skeleton";
import { toast } from "@tutly/ui/toast";

import { NewRoom } from "./NewRoom";

type RoomRow = RouterOutputs["rooms"]["list"][number];

export default function RoomsPage() {
  const now = useNow();
  const { user } = useAuthSession();
  const {
    data: rooms,
    isError,
    refetch,
  } = api.rooms.list.useQuery(undefined, { refetchInterval: 30_000 });
  const { data: past = [] } = api.rooms.past.useQuery();
  const [isMaking, setMaking] = useState(false);
  const [about, setAbout] = useState<Reported | null>(null);

  if (!rooms)
    return isError ? (
      <LoadError onRetry={() => void refetch()} />
    ) : (
      <div className="grid gap-3">
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="rounded-item h-16" />
        ))}
      </div>
    );
  const isAsked = ({ coming, startsAt }: RoomRow) =>
    coming === null && startsAt !== null && startsAt > now;
  const asked = rooms.filter(isAsked);
  const own = rooms.filter((room) => !isAsked(room));
  return (
    <div className="mx-auto max-w-[73.5rem]">
      <PhoneTitle>Rooms</PhoneTitle>
      {rooms.length === 0 ? (
        <NoRoom
          meId={user?.id}
          image={user?.image}
          onMake={() => setMaking(true)}
        />
      ) : (
        <>
          <Section
            title="Your rooms"
            className="mt-0"
            aside={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setMaking(true)}
              >
                <Plus />
                New room
              </Button>
            }
          >
            <Rows>
              {own.map((room) => (
                <OwnRoom key={room.id} room={room} now={now} />
              ))}
            </Rows>
          </Section>
          {asked.length > 0 && (
            <Section title="Invitations">
              <Rows>
                {asked.map((room) => (
                  <Invitation key={room.id} room={room} now={now} />
                ))}
              </Rows>
            </Section>
          )}
        </>
      )}
      {past.length > 0 && (
        <Section title="No longer in">
          <Rows>
            {past.map(({ id, name, goneAt, isOut }) => (
              <Row
                key={id}
                title={name}
                facts={
                  isOut
                    ? `You were taken out ${onDay(goneAt, now)}`
                    : `You left ${onDay(goneAt, now)}`
                }
              >
                <Button
                  variant="secondary"
                  onClick={() => setAbout({ roomId: id })}
                >
                  <Flag />
                  Report
                </Button>
              </Row>
            ))}
          </Rows>
        </Section>
      )}
      <NewRoom isOpen={isMaking} onClose={() => setMaking(false)} />
      <ReportFromRoom about={about} onClose={() => setAbout(null)} />
    </div>
  );
}

const PLACES = ["top-0 left-0", "top-0.75 -right-1", "-bottom-1 left-2"];

/** Up to three of the others. */
function Faces({ people }: { people: RoomRow["people"] }) {
  const [only] = people;
  if (people.length <= 1)
    return <PersonAvatar accountId={only?.id} src={only?.image} size={44} />;
  return (
    <span className="relative size-11 shrink-0" aria-hidden>
      {people.slice(0, 3).map(({ id, image }, index) => (
        <PersonAvatar
          key={id}
          accountId={id}
          src={image}
          size={30}
          className={`absolute! shadow-[0_0_0_2px_var(--background)] ${PLACES[index]}`}
        />
      ))}
    </span>
  );
}

function OwnRoom({ room, now }: { room: RoomRow; now: Date }) {
  const { id, name, people, purpose, startsAt, endsAt } = room;
  const here = people.filter((one) => one.isHere);
  const facts =
    here.length > 0
      ? [
          hereWords(here.map((one) => firstName(one.name))),
          endsAt && `Break at ${timeOfDay(endsAt)}`,
        ]
      : [
          startsAt && startsAt > now
            ? `${meetWords(startsAt, now)}${purpose ? `: ${purpose}` : ""}`
            : hereWords([]),
          people.length > 1 && `${people.length + 1} people`,
        ];
  return (
    <Row
      lead={<Faces people={people} />}
      title={name}
      facts={facts.filter(Boolean)}
    >
      <Button asChild variant={here.length > 0 ? "default" : "secondary"}>
        <Link href={roomHref(id)} aria-label={`Open ${name}`}>
          {here.length > 0 ? "Join" : "Open"}
        </Link>
      </Button>
    </Row>
  );
}

function Invitation({ room, now }: { room: RoomRow; now: Date }) {
  const { id: roomId, name, maker, startsAt, people } = room;
  const utils = api.useUtils();
  const answer = api.rooms.answer.useMutation({
    onSuccess: () => utils.rooms.list.invalidate(),
    onError: (error) => toast.failed("send your answer", error),
  });
  const say = (coming: boolean) => answer.mutate({ roomId, coming });
  return (
    <Row
      className="max-md:flex-wrap"
      lead={<Faces people={people} />}
      title={name}
      facts={[`From ${maker}`, startsAt && meetWords(startsAt, now)]}
    >
      <span className="flex gap-2 max-md:w-full max-md:pl-14">
        <Button
          variant="secondary"
          disabled={answer.isPending}
          onClick={() => say(false)}
        >
          Not this time
        </Button>
        <Button
          variant="secondary"
          disabled={answer.isPending}
          onClick={() => say(true)}
        >
          I am coming
        </Button>
      </span>
    </Row>
  );
}

const FREE = ["left-1/2 top-[13%]", "left-[13%] top-1/2", "left-[87%] top-1/2"];

function NoRoom({
  meId,
  image,
  onMake,
}: {
  meId: string | undefined;
  image: string | null | undefined;
  onMake: () => void;
}) {
  return (
    <section
      data-slot="panel"
      className="bg-panel rounded-panel grid min-h-110 place-content-center justify-items-center px-6 py-12 text-center"
    >
      <span className="relative mb-6 size-42.5" aria-hidden>
        <i className="bg-background dark:bg-raised absolute inset-10 rounded-full" />
        {FREE.map((place) => (
          <i
            key={place}
            className={`absolute size-10 -translate-1/2 rounded-full border-[1.75px] border-dashed border-[color-mix(in_srgb,var(--muted-foreground)_55%,var(--panel))] ${place}`}
          />
        ))}
        <PersonAvatar
          accountId={meId}
          src={image}
          size={40}
          className="absolute! top-[87%] left-1/2 -translate-1/2"
        />
      </span>
      <h2 className="text-section text-xl font-[650]">
        A table for you and your friends
      </h2>
      <p className="text-muted-foreground mt-1.5 max-w-85 leading-[1.5]">
        One timer for everybody, and you see who is here. No camera, no
        microphone.
      </p>
      <Button className="mt-6" onClick={onMake}>
        Make a room
      </Button>
    </section>
  );
}
