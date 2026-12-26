"use client";

import { Check, Copy, ExternalLink } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "@tutly/ui/toast";

import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { RadioGroup, RadioGroupItem } from "@tutly/ui/radio-group";
import { Skeleton } from "@tutly/ui/skeleton";
import { Switch } from "@tutly/ui/switch";
import { cn } from "@tutly/utils";

import { isNative } from "@/lib/native";
import { openExternalUrl } from "@/lib/native-files";
import { copyLink, profileUrl } from "@/lib/profile-link";
import { api, type RouterOutputs } from "@/trpc/react";

import { HandleField } from "./HandleField";
import { OpenToAnyoneDialog } from "./OpenToAnyoneDialog";

type Settings = RouterOutputs["profile"]["settings"];
type Audience = Settings["audience"];
type Section = Settings["hiddenSections"][number];

const SECTIONS: { value: Section; label: string; adultsOnly?: boolean }[] = [
  { value: "about", label: "About me, hobbies and experience" },
  { value: "skills", label: "Skills" },
  { value: "projects", label: "Projects" },
  { value: "certificates", label: "Certificates" },
  { value: "college", label: "College and courses" },
  { value: "links", label: "Social and coding links", adultsOnly: true },
  { value: "activity", label: "Activity and badges", adultsOnly: true },
];

export function AudienceCard() {
  const settings = api.profile.settings.useQuery();

  return (
    <Card
      id="who-can-see"
      className="bg-card gap-0 rounded-xl border p-4 shadow-sm sm:p-6"
    >
      <h2 className="text-foreground text-base font-semibold">
        Who can see your profile
      </h2>
      {settings.data ? (
        <Choices settings={settings.data} />
      ) : settings.isLoading ? (
        <div className="mt-4 grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
        </div>
      ) : (
        <div className="text-muted-foreground mt-2 flex flex-wrap items-center gap-3 text-sm">
          Your settings could not be loaded.
          <Button
            size="sm"
            variant="outline"
            onClick={() => void settings.refetch()}
          >
            Try again
          </Button>
        </div>
      )}
    </Card>
  );
}

/** Who can see the page, its link and its parts. Also used in a dialog. */
export function Choices({ settings }: { settings: Settings }) {
  const id = useId();
  const utils = api.useUtils();
  const [isOpening, setIsOpening] = useState(false);
  const refresh = () => {
    void utils.profile.invalidate();
    void utils.users.getPublicProfile.invalidate();
  };

  // A failed change is reported for every mutation without its own onError.
  const setAudience = api.profile.setAudience.useMutation({
    networkMode: "always",
    onSuccess: ({ audience }) => {
      utils.profile.settings.setData(
        undefined,
        (now) => now && { ...now, audience },
      );
      toast.saved();
    },
    onSettled: refresh,
  });
  const audience =
    (setAudience.isPending && setAudience.variables.audience) ||
    settings.audience;

  const setHidden = api.profile.setHiddenSections.useMutation({
    scope: { id: "profile-sections" },
    networkMode: "always",
    onMutate: async ({ sections }) => {
      await utils.profile.settings.cancel();
      const before = utils.profile.settings.getData();
      utils.profile.settings.setData(
        undefined,
        (now) => now && { ...now, hiddenSections: sections },
      );
      return { before };
    },
    onSettled: (_data, error, _input, context) => {
      if (error) utils.profile.settings.setData(undefined, context?.before);
      refresh();
    },
  });

  const options: { value: Audience; label: string; text: string }[] = [
    {
      value: "ONLY_ME",
      label: "Only me",
      text: "Your mentor and your college's staff can still see it.",
    },
    {
      value: "COLLEGE",
      label: "Only my college",
      text: "Everyone at your college who is signed in.",
    },
    {
      value: "ANYONE",
      label: "Anyone with the link",
      text: settings.staysInCollege
        ? "Your college keeps profiles inside the college."
        : settings.under18
          ? "You can choose this from the age of 18."
          : "Also people without a Tutly account.",
    },
  ];

  return (
    <div className="mt-4 grid gap-6 lg:grid-cols-2">
      <RadioGroup
        value={audience}
        disabled={setAudience.isPending}
        aria-label="Who can see your profile"
        className="content-start gap-2"
        onValueChange={(value) => {
          if (value === "ANYONE") setIsOpening(true);
          else setAudience.mutate({ audience: value as "ONLY_ME" | "COLLEGE" });
        }}
      >
        {options.map(({ value, label, text }) => {
          const isDisabled =
            value === "ANYONE" && (settings.under18 || settings.staysInCollege);
          return (
            <label
              key={value}
              htmlFor={`${id}-${value}`}
              className={cn(
                "flex items-start gap-3 rounded-lg border p-3",
                audience === value && "border-primary bg-primary/5",
                isDisabled
                  ? "opacity-70"
                  : "hover:bg-accent/40 cursor-pointer transition-colors",
              )}
            >
              <RadioGroupItem
                id={`${id}-${value}`}
                value={value}
                disabled={isDisabled}
                aria-describedby={`${id}-${value}-text`}
                className="mt-0.5"
              />
              <span className="min-w-0">
                <span className="text-foreground block text-sm font-medium">
                  {label}
                </span>
                <span
                  id={`${id}-${value}-text`}
                  className="text-muted-foreground block text-xs"
                >
                  {text}
                </span>
              </span>
            </label>
          );
        })}
      </RadioGroup>

      <div className="space-y-5">
        <ProfileLink handle={settings.handle} audience={settings.audience} />
        <fieldset className="sm:space-y-2">
          <legend className="text-foreground mb-2 text-sm font-medium">
            What others can see
          </legend>
          {SECTIONS.map(({ value, label, adultsOnly }) => {
            const isForced = !!adultsOnly && settings.under18;
            const isHidden = settings.hiddenSections.includes(value);
            return (
              <div key={value} className="flex items-center gap-3">
                <Switch
                  id={`${id}-${value}`}
                  checked={!isHidden && !isForced}
                  disabled={isForced}
                  onCheckedChange={(isShown) =>
                    setHidden.mutate({
                      sections: isShown
                        ? settings.hiddenSections.filter((it) => it !== value)
                        : [...settings.hiddenSections, value],
                    })
                  }
                />
                <label
                  htmlFor={`${id}-${value}`}
                  className="text-foreground flex-1 cursor-pointer py-2.5 text-sm sm:py-0"
                >
                  {label}
                  {isForced && (
                    <span className="text-muted-foreground">
                      {" "}
                      (hidden until you are 18)
                    </span>
                  )}
                </label>
              </div>
            );
          })}
        </fieldset>
      </div>

      {isOpening && (
        <OpenToAnyoneDialog
          prefix={linkPrefix()}
          handle={settings.handle}
          onClose={() => setIsOpening(false)}
        />
      )}
    </div>
  );
}

const linkPrefix = () => profileUrl("").replace(/^https?:\/\//, "");

function ProfileLink({
  handle,
  audience,
}: {
  handle: string | null;
  audience: Audience;
}) {
  const [isChanging, setIsChanging] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  if (!handle || isChanging) {
    return (
      <HandleField
        prefix={linkPrefix()}
        current={handle}
        onSaved={() => setIsChanging(false)}
        onCancel={handle ? () => setIsChanging(false) : undefined}
      />
    );
  }

  const copy = async () => {
    try {
      if ((await copyLink(profileUrl(handle))) !== "copied") return;
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      toast.failed("copy the link");
    }
  };

  // The phone app shows it in a browser where nobody is signed in.
  const canOpen = audience === "ANYONE" || !isNative();

  return (
    <div className="space-y-2">
      <p className="text-foreground text-sm font-medium">Your link</p>
      <p className="bg-muted/40 text-foreground rounded-md border px-3 py-2 text-sm break-all">
        <span className="text-muted-foreground">{linkPrefix()}</span>
        {handle}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => void copy()} className="gap-1.5">
          {isCopied ? (
            <Check className="size-3.5" />
          ) : (
            <Copy className="size-3.5" />
          )}
          {isCopied ? "Copied" : "Copy link"}
        </Button>
        {canOpen && (
          <Button size="sm" variant="outline" asChild className="gap-1.5">
            <a
              href={profileUrl(handle)}
              target="_blank"
              rel="noopener"
              onClick={(event) => {
                if (!isNative()) return;
                event.preventDefault();
                void openExternalUrl(profileUrl(handle));
              }}
            >
              <ExternalLink className="size-3.5" />
              Open page
            </a>
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => setIsChanging(true)}>
          Change
        </Button>
      </div>
    </div>
  );
}
