"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Eye, Pencil, Plus, Share2 } from "lucide-react";

import { Choices } from "@/app/(protected)/profile/_components/AudienceCard";
import { useHeading } from "@/components/shell/heading";
import { useClientSession } from "@/lib/auth/client";
import { api } from "@/trpc/react";
import { Button } from "@tutly/ui/button";
import { LoadError } from "@tutly/ui/empty-state";
import { Facts, Panel } from "@tutly/ui/panel";
import { Section, SectionAction } from "@tutly/ui/section";
import { TabRow } from "@tutly/ui/tab-row";

import type { Page } from "../types";
import type { Editor } from "./next-steps";
import type { Settings } from "./ShareDialog";
import { Portfolio } from "../Portfolio";
import { PortfolioSkeleton } from "../PublicProfile";
import { EditDialog } from "./EditDialog";
import {
  AboutDialog,
  ExperienceDialog,
  LinksDialog,
  SkillsDialog,
} from "./editors";
import { IntroDialog } from "./IntroDialog";
import { nextSteps } from "./next-steps";
import { linkText, ShareDialog } from "./ShareDialog";
import { StartView, Steps } from "./StartView";
import { WorkDialog } from "./WorkDialog";

type Open = Editor | "share" | "audience";

const EDITORS: Record<
  Editor,
  React.ComponentType<{ page: Page; onClose: () => void }>
> = {
  intro: IntroDialog,
  work: WorkDialog,
  links: LinksDialog,
  skills: SkillsDialog,
  experience: ExperienceDialog,
  about: AboutDialog,
};

const VIEWS = [
  { name: "OWN", label: "Your page" },
  { name: "COLLEGE", label: "My college sees" },
  { name: "ANYONE", label: "Anyone sees" },
] as const;
type View = (typeof VIEWS)[number]["name"];

const WHO = {
  ONLY_ME: "Only you",
  COLLEGE: "Your college",
  ANYONE: "Anyone with the link",
} as const;

function Action({
  icon: Icon,
  children,
  onClick,
}: {
  icon: typeof Pencil;
  children: string;
  onClick: () => void;
}) {
  return (
    <SectionAction
      onClick={onClick}
      className="text-foreground inline-flex items-center gap-1.5 font-[550]"
    >
      <Icon className="size-3.5" aria-hidden />
      {children}
    </SectionAction>
  );
}

/** What visitors get, or in one sentence why they get nothing. */
function AsOthers({
  view,
  settings,
  onChange,
}: {
  view: Exclude<View, "OWN">;
  settings: Settings;
  onChange: () => void;
}) {
  const { audience } = settings;
  const isOpen =
    audience === "ANYONE" || (view === "COLLEGE" && audience === "COLLEGE");
  const preview = api.profile.preview.useQuery(undefined, { enabled: isOpen });
  if (!isOpen)
    return (
      <Panel className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <p>
          {view === "COLLEGE"
            ? "Your college does not see your page. Only you do, your mentor and the staff."
            : "Only people at your college can open your page."}
        </p>
        <Button variant="secondary" onClick={onChange}>
          Change
        </Button>
      </Panel>
    );
  if (preview.isPending) return <PortfolioSkeleton />;
  if (preview.isError)
    return <LoadError onRetry={() => void preview.refetch()} />;
  return <Portfolio page={preview.data} />;
}

function LinkPanel({
  settings,
  onLook,
  onChange,
}: {
  settings: Settings;
  onLook: () => void;
  onChange: () => void;
}) {
  return (
    <Panel title="Your link">
      {settings.handle && (
        <p className="text-muted-foreground mb-1 break-all">
          {linkText(settings.handle)}
        </p>
      )}
      <Facts items={[{ name: "Who sees it", value: WHO[settings.audience] }]} />
      <div className="mt-3 grid gap-2">
        <Button variant="secondary" onClick={onChange}>
          {settings.handle ? "Change" : "Choose your link"}
        </Button>
        <Button variant="secondary" onClick={onLook}>
          <Eye />
          Look at it as others do
        </Button>
      </div>
    </Panel>
  );
}

/** From Home: to the coding profiles, or to where they are added. */
function GoToCoding({ onAdd }: { onAdd: () => void }) {
  const add = useRef(onAdd);
  useEffect(() => {
    if (window.location.hash !== "#coding") return;
    const place = document.getElementById("coding");
    if (place?.firstElementChild) place.scrollIntoView();
    else add.current();
  }, []);
  return null;
}

export default function OwnPage() {
  useHeading("Profile");
  const { data: session } = useClientSession();
  const username = session?.user?.username;
  const page = api.users.getPublicProfile.useQuery(
    { username: username ?? "" },
    { enabled: Boolean(username) },
  );
  const settings = api.profile.settings.useQuery();
  const isStudent = session?.user?.role === "STUDENT";
  const isStart =
    isStudent &&
    page.data !== undefined &&
    !("isPrivate" in page.data) &&
    page.data.work.length === 0;
  const handIns = api.portfolio.handIns.useQuery(undefined, {
    enabled: isStart,
  });
  const [view, setView] = useState<View>("OWN");
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);

  if (page.isError || settings.isError)
    return (
      <LoadError
        onRetry={() => {
          void page.refetch();
          void settings.refetch();
        }}
      />
    );
  if (!page.data || !settings.data || (isStart && handIns.isPending))
    return <PortfolioSkeleton />;
  if ("isPrivate" in page.data) return null;

  const own = page.data;
  const look = () => {
    setView(settings.data.audience === "ANYONE" ? "ANYONE" : "COLLEGE");
    window.scrollTo({ top: 0 });
  };
  // One at a time: the next one shows when this one is done.
  const steps = nextSteps(own).slice(0, 1);
  const Editing = open && open in EDITORS ? EDITORS[open as Editor] : null;

  return (
    <div className="mx-auto max-w-293">
      <GoToCoding onAdd={() => setOpen("links")} />
      {/* Before there is anything on the page, there is nothing to compare. */}
      {(!isStart || view !== "OWN") && (
        <TabRow
          tabs={VIEWS}
          value={view}
          onChange={setView}
          label="Who is looking"
          className="mb-6"
        />
      )}
      {view !== "OWN" ? (
        <AsOthers
          view={view}
          settings={settings.data}
          onChange={() => setOpen("audience")}
        />
      ) : isStart ? (
        <StartView
          page={own}
          handIns={handIns.data ?? []}
          onEdit={setOpen}
          aside={
            <LinkPanel
              settings={settings.data}
              onLook={look}
              onChange={() => setOpen("audience")}
            />
          }
        />
      ) : (
        <>
          <Portfolio
            page={own}
            own={{
              head: (
                <>
                  <Button variant="secondary" onClick={() => setOpen("intro")}>
                    <Pencil />
                    Edit
                  </Button>
                  <Button onClick={() => setOpen("share")}>
                    <Share2 />
                    Share
                  </Button>
                </>
              ),
              work: (
                <Action icon={Pencil} onClick={() => setOpen("work")}>
                  Choose
                </Action>
              ),
              skills: (
                <Action icon={Plus} onClick={() => setOpen("skills")}>
                  Add
                </Action>
              ),
              experience: (
                <Action icon={Pencil} onClick={() => setOpen("experience")}>
                  Edit
                </Action>
              ),
              coding: (
                <Action icon={Pencil} onClick={() => setOpen("links")}>
                  Edit
                </Action>
              ),
              about: (
                <Action icon={Pencil} onClick={() => setOpen("about")}>
                  Edit
                </Action>
              ),
            }}
          />
          <div className="mt-2 grid gap-x-12 gap-y-9 lg:grid-cols-[minmax(0,1fr)_21.5rem]">
            <div className="min-w-0">
              {steps.length > 0 && (
                <Section title="Next for your page">
                  <Steps steps={steps} onEdit={setOpen} />
                </Section>
              )}
            </div>
            <aside className="lg:mt-9">
              <LinkPanel
                settings={settings.data}
                onLook={look}
                onChange={() => setOpen("audience")}
              />
            </aside>
          </div>
        </>
      )}
      {view === "OWN" && (
        <p className="text-muted-foreground text-small mt-10">
          Phone, address, birth date and documents are never on this page.{" "}
          <Link
            href="/profile/details"
            className="text-foreground font-[550] underline-offset-4 hover:underline"
          >
            Private details
          </Link>
        </p>
      )}

      {Editing && <Editing page={own} onClose={close} />}
      {open === "share" && (
        <ShareDialog
          name={own.name}
          settings={settings.data}
          onChangeAudience={() => setOpen("audience")}
          onClose={close}
        />
      )}
      {open === "audience" && (
        <EditDialog
          title="Who sees your page"
          onClose={close}
          className="sm:max-w-190"
        >
          <Choices settings={settings.data} />
        </EditDialog>
      )}
    </div>
  );
}
