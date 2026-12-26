"use client";

import { useState } from "react";
import { X } from "lucide-react";

import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";
import { Rows } from "@tutly/ui/row";
import { toast } from "@tutly/ui/toast";

import type { Page } from "../types";
import { period, rowsOf, textOf } from "../types";
import { EditDialog } from "./EditDialog";
import { Field } from "./Field";
import { useSaved } from "./use-saved";

interface Props {
  page: Page;
  onClose: () => void;
}

/** Saves the given columns of the profile and closes. */
function useUpdateProfile(onClose: () => void) {
  const saved = useSaved();
  return api.users.updateUserProfile.useMutation({
    onSuccess: async () => {
      await saved();
      onClose();
    },
    onError: (error) => toast.failed("save this", error),
  });
}

export function AboutDialog({ page, onClose }: Props) {
  const update = useUpdateProfile(onClose);
  const [aboutMe, setAboutMe] = useState(page.profile?.aboutMe ?? "");
  const [likes, setLikes] = useState((page.profile?.hobbies ?? []).join(", "));
  return (
    <EditDialog
      title="About you"
      onClose={onClose}
      isSaving={update.isPending}
      onSave={() =>
        update.mutate({
          profile: {
            aboutMe: aboutMe.trim(),
            hobbies: likes
              .split(",")
              .map((like) => like.trim())
              .filter(Boolean),
          },
        })
      }
    >
      <Field
        label="A few sentences"
        value={aboutMe}
        onChange={setAboutMe}
        rows={6}
        maxLength={1000}
        placeholder="Where do you come from, and what do you want to make?"
      />
      <Field
        label="What you like"
        value={likes}
        onChange={setLikes}
        maxLength={200}
        placeholder="Chess, hiking"
      />
    </EditDialog>
  );
}

const LINKS = [
  { group: "socialLinks", key: "linkedin", label: "LinkedIn" },
  { group: "socialLinks", key: "website", label: "Website" },
  { group: "professionalProfiles", key: "github", label: "GitHub" },
  { group: "professionalProfiles", key: "leetcode", label: "LeetCode" },
  { group: "professionalProfiles", key: "codechef", label: "CodeChef" },
  { group: "professionalProfiles", key: "codeforces", label: "Codeforces" },
  { group: "professionalProfiles", key: "hackerrank", label: "HackerRank" },
  { group: "socialLinks", key: "twitter", label: "X" },
] as const;

type Links = Record<string, string>;

export function LinksDialog({ page, onClose }: Props) {
  const update = useUpdateProfile(onClose);
  const [links, setLinks] = useState<Links>(() =>
    Object.fromEntries(
      LINKS.map(({ group, key }) => [key, textOf(page.profile?.[group], key)]),
    ),
  );
  // What is stored beside these stays, such as sites this form does not know.
  const withChanges = (group: (typeof LINKS)[number]["group"]): Links => ({
    ...((page.profile?.[group] ?? {}) as Links),
    ...Object.fromEntries(
      LINKS.filter((link) => link.group === group).map(({ key }) => [
        key,
        links[key]?.trim() ?? "",
      ]),
    ),
  });
  return (
    <EditDialog
      title="Your other pages"
      text="Your name on the site is enough. Leave empty what you do not have."
      onClose={onClose}
      isSaving={update.isPending}
      onSave={() =>
        update.mutate({
          profile: {
            socialLinks: withoutNull(withChanges("socialLinks")),
            professionalProfiles: withoutNull(
              withChanges("professionalProfiles"),
            ),
          },
        })
      }
    >
      <div className="grid gap-4.5 sm:grid-cols-2">
        {LINKS.map(({ key, label }) => (
          <Field
            key={key}
            label={label}
            value={links[key] ?? ""}
            onChange={(value) => setLinks((now) => ({ ...now, [key]: value }))}
            maxLength={200}
          />
        ))}
      </div>
    </EditDialog>
  );
}

const withoutNull = (links: Links): Links =>
  Object.fromEntries(
    Object.entries(links).filter(([, value]) => typeof value === "string"),
  );

export function SkillsDialog({ page, onClose }: Props) {
  const saved = useSaved();
  const [skills, setSkills] = useState(page.profile?.skills ?? []);
  const [typed, setTyped] = useState("");
  const update = api.users.updateProfileExtended.useMutation({
    onSuccess: async () => {
      await saved();
      onClose();
    },
    onError: (error) => toast.failed("save the skills", error),
  });
  const withTyped = () => {
    const known = new Set(skills.map((skill) => skill.toLowerCase()));
    const added = typed
      .split(",")
      .map((skill) => skill.trim().slice(0, 40))
      .filter((skill) => skill && !known.has(skill.toLowerCase()));
    return [...skills, ...added].slice(0, 30);
  };
  return (
    <EditDialog
      title="Skills"
      text="Tutly counts the ones it sees in your work. Add what it cannot see."
      onClose={onClose}
      isSaving={update.isPending}
      onSave={() => update.mutate({ skills: withTyped() })}
    >
      {skills.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {skills.map((skill) => (
            <li
              key={skill}
              className="bg-soft text-small flex h-9 items-center gap-1 rounded-full pr-1 pl-3.5 font-[550]"
            >
              {skill}
              <button
                type="button"
                aria-label={`Remove ${skill}`}
                className="hover:bg-track text-muted-foreground grid size-7 cursor-pointer place-items-center rounded-full"
                onClick={() =>
                  setSkills((now) => now.filter((each) => each !== skill))
                }
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <Input
          aria-label="Another skill"
          value={typed}
          maxLength={200}
          placeholder="Lettering, public speaking"
          onChange={(event) => setTyped(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || !typed.trim()) return;
            event.preventDefault();
            setSkills(withTyped());
            setTyped("");
          }}
        />
        <Button
          type="button"
          variant="secondary"
          disabled={!typed.trim()}
          onClick={() => {
            setSkills(withTyped());
            setTyped("");
          }}
        >
          Add
        </Button>
      </div>
    </EditDialog>
  );
}

interface Job {
  role: string;
  company: string;
  from: string;
  to: string;
  description: string;
}
const NEW_JOB: Job = {
  role: "",
  company: "",
  from: "",
  to: "",
  description: "",
};

const monthOf = (date: string) => /^\d{4}-\d{2}/.exec(date)?.[0] ?? "";
const firstDay = (month: string) =>
  month ? `${month}-01T00:00:00.000Z` : undefined;

/** Fields this form does not show stay as they are. */
export function ExperienceDialog({ page, onClose }: Props) {
  const update = useUpdateProfile(onClose);
  const jobs = rowsOf(page.profile?.experiences);
  const [index, setIndex] = useState<number | null>(
    jobs.length === 0 ? 0 : null,
  );
  const stored = index === null ? undefined : jobs[index];
  const [job, setJob] = useState(NEW_JOB);
  const set = (key: keyof Job) => (value: string) =>
    setJob((now) => ({ ...now, [key]: value }));
  const open = (at: number) => {
    const row = jobs[at];
    setIndex(at);
    setJob(
      row
        ? {
            role: textOf(row, "role"),
            company: textOf(row, "company"),
            from: monthOf(textOf(row, "startDate")),
            to: monthOf(textOf(row, "endDate")),
            description: textOf(row, "description"),
          }
        : NEW_JOB,
    );
  };
  const save = (experiences: Record<string, unknown>[]) =>
    update.mutate({ profile: { experiences } });

  if (index === null)
    return (
      <EditDialog title="Experience" onClose={onClose}>
        <Rows>
          {jobs.map((row, at) => (
            <li key={at} className="flex items-center gap-3 py-3.25">
              <div className="min-w-0 flex-1">
                <p className="text-item truncate">
                  {[textOf(row, "role"), textOf(row, "company")]
                    .filter(Boolean)
                    .join(", ")}
                </p>
                <p className="text-muted-foreground text-small">
                  {period(textOf(row, "startDate"), textOf(row, "endDate"))}
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => open(at)}
              >
                Edit
              </Button>
            </li>
          ))}
        </Rows>
        <Button
          type="button"
          variant="secondary"
          className="w-fit"
          onClick={() => open(jobs.length)}
        >
          Add another
        </Button>
      </EditDialog>
    );

  const isEmpty = !job.role.trim() && !job.company.trim();
  return (
    <EditDialog
      title={stored ? "Change this" : "What did you do?"}
      onClose={onClose}
      isSaving={update.isPending || isEmpty}
      onSave={() => {
        if (isEmpty) return;
        const next = [...jobs];
        next[index] = {
          ...stored,
          role: job.role.trim(),
          company: job.company.trim(),
          startDate: firstDay(job.from),
          endDate: firstDay(job.to),
          description: job.description.trim(),
        };
        save(next);
      }}
    >
      <Field
        label="What"
        value={job.role}
        onChange={set("role")}
        maxLength={80}
        placeholder="Web intern"
      />
      <Field
        label="Where"
        value={job.company}
        onChange={set("company")}
        maxLength={80}
        placeholder="A company, a club or an event"
      />
      <div className="grid grid-cols-2 gap-4.5">
        <Field
          label="From"
          type="month"
          value={job.from}
          onChange={set("from")}
        />
        <Field label="To" type="month" value={job.to} onChange={set("to")} />
      </div>
      <Field
        label="In one or two sentences"
        value={job.description}
        onChange={set("description")}
        maxLength={300}
        rows={3}
      />
      {stored && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-danger -ml-2.5 w-fit"
          disabled={update.isPending}
          onClick={() => save(jobs.filter((_, at) => at !== index))}
        >
          Remove
        </Button>
      )}
    </EditDialog>
  );
}
