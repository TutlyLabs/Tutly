"use client";

import { useId } from "react";
import { Bot, CodeXml, Folder, UserRound, type LucideIcon } from "lucide-react";

import type { ModuleName } from "@tutly/auth/modules";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { Switch } from "@tutly/ui/switch";
import { toast } from "@tutly/ui/toast";

import { api } from "@/trpc/react";
import { useSettingsSaved } from "./use-settings-saved";

/** Only what already goes away when it is off. */
const FEATURES: {
  name: ModuleName;
  icon: LucideIcon;
  title: string;
  text: string;
}[] = [
  {
    name: "code",
    icon: CodeXml,
    title: "Playgrounds and coding profiles",
    text: "For programming courses. Assignments with code work without it",
  },
  {
    name: "public_profiles",
    icon: UserRound,
    title: "Public profiles",
    text: "Students decide for themselves. Off for schools with children",
  },
  {
    name: "files",
    icon: Folder,
    title: "Files",
    text: "Everybody has a place for their own files",
  },
  {
    name: "assistant",
    icon: Bot,
    title: "Assistant",
    text: "Teachers ask about their courses. Names, emails and marks of students go to Google",
  },
];

export function Features({
  modules,
}: {
  modules: Record<ModuleName, boolean>;
}) {
  const id = useId();
  const utils = api.useUtils();
  const onSaved = useSettingsSaved();
  const change = api.college.setModule.useMutation({
    scope: { id: "college-features" },
    onMutate: async ({ name, isOn }) => {
      await utils.college.settings.cancel();
      utils.college.settings.setData(
        undefined,
        (now) => now && { ...now, modules: { ...now.modules, [name]: isOn } },
      );
    },
    onError: (error) => toast.failed("change the feature", error),
    onSettled: onSaved,
  });

  return (
    <Section title="What your college uses" className="mt-7 max-w-205">
      <p className="text-muted-foreground -mt-1.5 mb-1.5">
        What is off is in nobody&apos;s menu. Nothing is deleted.
      </p>
      <Rows>
        {FEATURES.map(({ name, icon: Icon, title, text }) => (
          <Row
            key={name}
            lead={
              <RowMark>
                <Icon />
              </RowMark>
            }
            title={<label htmlFor={`${id}-${name}`}>{title}</label>}
            // Never cut short: one of them says where data goes.
            below={<p className="text-muted-foreground text-small">{text}</p>}
          >
            <Switch
              id={`${id}-${name}`}
              checked={modules[name]}
              onCheckedChange={(isOn) => change.mutate({ name, isOn })}
            />
          </Row>
        ))}
      </Rows>
    </Section>
  );
}
