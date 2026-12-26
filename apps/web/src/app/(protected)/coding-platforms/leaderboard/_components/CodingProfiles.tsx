"use client";

import { useState } from "react";
import Link from "next/link";
import { keepPreviousData } from "@tanstack/react-query";
import { Code } from "lucide-react";
import type { IconType } from "react-icons";
import {
  SiCodechef,
  SiCodeforces,
  SiHackerrank,
  SiLeetcode,
} from "react-icons/si";

import { PhoneTitle } from "@/components/shell/PhoneTitle";
import { SearchBox } from "@/components/teach/SearchBox";
import { UserLink } from "@/components/UserLink";
import { api, type RouterOutputs } from "@/trpc/react";
import { useDebounce } from "@tutly/hooks";
import { Button } from "@tutly/ui/button";
import { EmptyState, LoadError } from "@tutly/ui/empty-state";
import { PersonAvatar } from "@tutly/ui/person-avatar";
import { Row, Rows } from "@tutly/ui/row";
import { Skeleton } from "@tutly/ui/skeleton";

type Person =
  RouterOutputs["codingPlatforms"]["listCodingProfiles"]["items"][number];

const PAGE = 30;

const PLATFORMS: {
  key: string;
  name: string;
  icon: IconType | typeof Code;
  home: string;
}[] = [
  {
    key: "leetcode",
    name: "LeetCode",
    icon: SiLeetcode,
    home: "https://leetcode.com/",
  },
  {
    key: "codeforces",
    name: "Codeforces",
    icon: SiCodeforces,
    home: "https://codeforces.com/profile/",
  },
  {
    key: "codechef",
    name: "CodeChef",
    icon: SiCodechef,
    home: "https://codechef.com/users/",
  },
  {
    key: "hackerrank",
    name: "HackerRank",
    icon: SiHackerrank,
    home: "https://hackerrank.com/profile/",
  },
  {
    key: "interviewbit",
    name: "InterviewBit",
    icon: Code,
    home: "https://interviewbit.com/profile/",
  },
];

/** Where the people around a student practise. No scores and no places. */
export default function CodingProfiles() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const asked = useDebounce(search.trim(), 300);
  const { data, isError, refetch } =
    api.codingPlatforms.listCodingProfiles.useQuery(
      { search: asked || undefined, page, limit: PAGE },
      { placeholderData: keepPreviousData },
    );
  const isEmpty = data?.total === 0 && !asked;

  return (
    <div className="max-w-[52rem]">
      <PhoneTitle>Coding profiles</PhoneTitle>
      {!isEmpty && (
        <SearchBox
          label="Search people"
          value={search}
          onChange={(words) => {
            setSearch(words);
            setPage(1);
          }}
          className="mb-3 md:max-w-80"
        />
      )}
      {isError ? (
        <LoadError onRetry={() => void refetch()} />
      ) : !data ? (
        <PeopleSkeleton />
      ) : data.total === 0 ? (
        <Nobody asked={asked} />
      ) : (
        <Rows>
          {data.items.map((person) => (
            <PersonRow key={person.user.id} person={person} />
          ))}
        </Rows>
      )}
      {data && data.totalPages > 1 && (
        <div className="mt-5 flex items-center justify-center gap-3">
          <Button
            variant="secondary"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Back
          </Button>
          <span className="text-muted-foreground text-small">
            Page {page} of {data.totalPages}
          </span>
          <Button
            variant="secondary"
            disabled={page >= data.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}

function PersonRow({ person: { user, handles } }: { person: Person }) {
  const name = user.name ?? user.username;
  return (
    <Row
      className="max-md:flex-wrap"
      lead={<PersonAvatar accountId={user.id} src={user.image} size={40} />}
      title={<UserLink username={user.username}>{name}</UserLink>}
    >
      <ul className="flex gap-1 max-md:w-full max-md:pl-13">
        {PLATFORMS.map(({ key, name: platform, icon: Icon, home }) => {
          const handle = handles[key];
          return (
            handle && (
              <li key={key}>
                <a
                  href={`${home}${encodeURIComponent(handle)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`${platform}: ${handle}`}
                  aria-label={`${name} on ${platform}`}
                  className="bg-soft hover:bg-track grid size-9.5 place-items-center rounded-full transition-colors duration-150"
                >
                  <Icon className="size-4.5" aria-hidden />
                </a>
              </li>
            )
          );
        })}
      </ul>
    </Row>
  );
}

const Nobody = ({ asked }: { asked: string }) =>
  asked ? (
    <p className="text-muted-foreground py-3">Nobody is called “{asked}”.</p>
  ) : (
    <EmptyState
      thing="speech"
      title="Nobody has added one yet"
      action={
        <Button asChild>
          <Link href="/profile">Add yours</Link>
        </Button>
      }
    >
      People who share your mentor or course find each other here.
    </EmptyState>
  );

const PeopleSkeleton = () => (
  <div role="status" aria-label="Loading" className="divide-line divide-y">
    {Array.from({ length: 6 }, (_, index) => (
      <div key={index} className="flex items-center gap-3.5 py-3.25">
        <Skeleton className="size-10 rounded-full" />
        <Skeleton className="h-4 w-1/3 rounded-md" />
        <Skeleton className="ml-auto h-9.5 w-28 rounded-full" />
      </div>
    ))}
  </div>
);
