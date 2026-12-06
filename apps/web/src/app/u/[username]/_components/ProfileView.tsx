"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Linkedin,
  Twitter,
  Globe,
  ExternalLink,
  MapPin,
  Calendar,
  BookOpen,
  Share2,
  Briefcase,
  GraduationCap,
  ArrowLeft,
  MessageSquare,
  FolderOpen,
  Link2,
  Sparkles,
  Plus,
  BadgeCheck,
  Lock,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
  DialogFooter,
  DialogClose,
} from "@tutly/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@tutly/ui/tooltip";
import { Input } from "@tutly/ui/input";
import { Textarea } from "@tutly/ui/textarea";
import ProfessionalProfilesEditor from "@/app/(protected)/profile/_components/ProfessionalProfiles";
import SocialLinksEditor from "@/app/(protected)/profile/_components/SocialLinks";
import AcademicDetailsEditor from "@/app/(protected)/profile/_components/AcademicDetails";
import ExperienceEditor from "@/app/(protected)/profile/_components/Experience";
import { ProjectsEditor } from "@/app/(protected)/profile/_components/ProjectsEditor";
import {
  SiLeetcode,
  SiCodeforces,
  SiCodechef,
  SiHackerrank,
  SiGithub,
} from "react-icons/si";
import type { IconType } from "react-icons";

import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { EmptyState } from "@tutly/ui/empty-state";
import { cn } from "@tutly/utils";
import { format, differenceInMonths, differenceInYears } from "date-fns";
import { toast } from "sonner";
import { useClientSession } from "@/lib/auth/client";
import { useRouter } from "next/navigation";
import { api } from "@/trpc/react";
import type { RouterOutputs } from "@/trpc/react";
import { UserAvatar } from "@/components/UserAvatar";

interface SocialLinks {
  facebook?: string;
  linkedin?: string;
  twitter?: string;
  quora?: string;
  website?: string;
}

interface ProfessionalProfiles {
  github?: string;
  leetcode?: string;
  codechef?: string;
  codeforces?: string;
  hackerrank?: string;
}

interface AcademicDetails {
  rollNumber?: string;
  cgpa?: string;
  branch?: string;
  section?: string;
  academicYear?: string;
  college?: string;
}

interface Experience {
  company?: string;
  role?: string;
  workLocation?: string;
  workCity?: string;
  startDate?: string;
  endDate?: string;
}

interface Project {
  title?: string;
  description?: string;
  url?: string;
  techStack?: string[];
}

interface ActivityDay {
  date: string;
  count: number;
}

type Profile = Extract<
  RouterOutputs["users"]["getPublicProfile"],
  { username: string }
>;

const ROLE_BADGE_VARIANTS: Record<
  string,
  "success" | "warning" | "info" | "secondary"
> = {
  INSTRUCTOR: "warning",
  MENTOR: "info",
  STUDENT: "success",
  ADMIN: "secondary",
};

const PLATFORM_ICONS: Record<
  string,
  { icon: IconType; color: string; url: (h: string) => string; label: string }
> = {
  github: {
    icon: SiGithub,
    color: "text-foreground",
    url: (h) => `https://github.com/${h}`,
    label: "GitHub",
  },
  leetcode: {
    icon: SiLeetcode,
    color: "text-foreground",
    url: (h) => `https://leetcode.com/${h}`,
    label: "LeetCode",
  },
  codeforces: {
    icon: SiCodeforces,
    color: "text-foreground",
    url: (h) => `https://codeforces.com/profile/${h}`,
    label: "Codeforces",
  },
  codechef: {
    icon: SiCodechef,
    color: "text-foreground",
    url: (h) => `https://codechef.com/users/${h}`,
    label: "CodeChef",
  },
  hackerrank: {
    icon: SiHackerrank,
    color: "text-foreground",
    url: (h) => `https://hackerrank.com/profile/${h}`,
    label: "HackerRank",
  },
};

export function ProfileView({ profile }: { profile: Profile }) {
  const { data: session } = useClientSession();
  const router = useRouter();
  const utils = api.useUtils();
  const isOwnProfile = session?.user?.username === profile.username;
  const isAdmin =
    session?.user?.role === "INSTRUCTOR" || session?.user?.isAdmin;
  const isLoggedIn = !!session?.user;
  const canViewPrivate = isOwnProfile || isAdmin;

  const createDM = api.chat.createOrGetDM.useMutation({
    onSuccess: ({ groupId }) => router.push(`/community?g=${groupId}`),
    onError: () => toast.error("Could not start conversation"),
  });

  const updateProfileMutation = api.users.updateUserProfile.useMutation({
    onSuccess: () => {
      toast.success("Saved");
      void utils.users.getPublicProfile.invalidate({
        username: profile.username,
      });
    },
    onError: () => toast.error("Failed to save"),
  });

  const updateExtended = api.users.updateProfileExtended.useMutation({
    onSuccess: () => {
      toast.success("Saved");
      void utils.users.getPublicProfile.invalidate({
        username: profile.username,
      });
    },
    onError: () => toast.error("Failed to save"),
  });

  const handleProfileUpdate = async (data: any) => {
    await updateProfileMutation.mutateAsync({ profile: data });
  };

  const p = profile.profile;
  const social = (p?.socialLinks ?? {}) as SocialLinks;
  const professional = (p?.professionalProfiles ?? {}) as ProfessionalProfiles;
  const academic = (p?.academicDetails ?? {}) as AcademicDetails;
  const experiences = (p?.experiences ?? []) as Experience[];
  const skills = p?.skills ?? [];
  const projects = ((p?.metadata as any)?.projects ?? []) as Project[];
  const address = (p?.address ?? {}) as {
    city?: string;
    state?: string;
    country?: string;
  };
  const location = [address.city, address.state].filter(Boolean).join(", ");

  const roleLabel =
    profile.role.charAt(0) + profile.role.slice(1).toLowerCase();
  const roleBadgeVariant = ROLE_BADGE_VARIANTS[profile.role] ?? "success";

  const handleShare = () => {
    void navigator.clipboard.writeText(window.location.href);
    toast.success("Profile link copied!");
  };

  const taughtCourses = profile.taughtCourses ?? [];
  const enrolledCourses = (profile.enrolledUsers ?? []).filter(
    (eu) => eu.course,
  );

  const hasSidebar =
    isOwnProfile ||
    skills.length > 0 ||
    Object.values(professional).some(Boolean) ||
    Object.values(social).some(Boolean) ||
    !!academic.college ||
    (p?.hobbies ?? []).length > 0 ||
    !!p?.aboutMe;

  const isVerified = true;

  return (
    <div className="bg-background min-h-dvh">
      <div className="bg-background border-b">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          {isLoggedIn ? (
            <Button variant="ghost" size="sm" onClick={() => router.back()}>
              <ArrowLeft />
              Back
            </Button>
          ) : (
            <Link href="/" className="flex items-center gap-2">
              <img
                src="/logo-with-bg.png"
                alt="Tutly"
                width={28}
                height={28}
                className="size-7 rounded-md border object-cover"
              />
              <span className="text-foreground text-base font-semibold tracking-tight">
                Tutly
              </span>
            </Link>
          )}
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={handleShare}>
              <Share2 />
              Share
            </Button>
            {!isLoggedIn && (
              <Button size="sm" asChild>
                <Link href="/sign-in">Sign in</Link>
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 py-4 sm:px-6 sm:py-6">
        <header className="bg-card rounded-xl border p-4 shadow-xs sm:p-6">
          <div>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
              <div className="relative w-fit shrink-0">
                <div className="rounded-full border">
                  <UserAvatar
                    src={profile.image}
                    name={profile.name}
                    size={88}
                  />
                </div>
                {isVerified && (
                  <TooltipProvider delayDuration={150}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span
                          tabIndex={0}
                          aria-label="Verified by Tutly"
                          className="border-card bg-primary text-primary-foreground focus-visible:ring-ring absolute -right-0.5 bottom-0 grid size-7 cursor-help place-items-center rounded-full border-2 focus-visible:ring-2 focus-visible:outline-none"
                        >
                          <BadgeCheck className="size-4" />
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="right" className="max-w-xs">
                        <p className="text-xs font-semibold">
                          Verified by Tutly
                        </p>
                        <p className="mt-0.5 text-xs opacity-90">
                          This is an authentic learner profile on Tutly.
                        </p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-foreground text-xl font-semibold tracking-tight sm:text-2xl">
                      {profile.name}
                    </h1>
                    <Badge variant={roleBadgeVariant}>{roleLabel}</Badge>
                  </div>
                  <p className="text-muted-foreground mt-0.5 font-mono text-sm">
                    @{profile.username}
                  </p>
                  {p?.headline && (
                    <p className="text-foreground mt-2 text-sm text-pretty">
                      {p.headline}
                    </p>
                  )}
                  <div className="text-muted-foreground mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    {location && (
                      <span className="flex items-center gap-1.5">
                        <MapPin className="size-3.5" />
                        {location}
                      </span>
                    )}
                    <span className="flex items-center gap-1.5">
                      <Calendar className="size-3.5" />
                      Joined {format(new Date(profile.createdAt), "MMM yyyy")}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {isOwnProfile && (
                    <Button asChild className="w-full sm:w-auto">
                      <Link href="/profile">Edit profile</Link>
                    </Button>
                  )}
                  {!isOwnProfile && isLoggedIn && (
                    <Button
                      className="w-full sm:w-auto"
                      onClick={() =>
                        createDM.mutate({ targetUserId: profile.id })
                      }
                      disabled={createDM.isPending}
                    >
                      <MessageSquare />
                      {createDM.isPending ? "Opening…" : "Message"}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </header>

        {canViewPrivate && profile.stats && (
          <PrivateStatsBanner stats={profile.stats} />
        )}
        {canViewPrivate && profile.instructorStats && (
          <PrivateInstructorStatsBanner stats={profile.instructorStats} />
        )}

        <div
          className={cn(
            "mt-4 grid min-w-0 gap-4",
            hasSidebar ? "lg:grid-cols-[300px_minmax(0,1fr)]" : "",
          )}
        >
          {hasSidebar && (
            <aside className="min-w-0 space-y-4">
              {p?.aboutMe ? (
                <Section title="About">
                  <p className="text-foreground text-sm leading-relaxed whitespace-pre-wrap">
                    {p.aboutMe}
                  </p>
                </Section>
              ) : isOwnProfile ? (
                <AddPlaceholder
                  title="About"
                  cta="Tell people about yourself"
                  tab="personal"
                  preview={
                    <div className="space-y-1.5">
                      <GhostLine width="100%" />
                      <GhostLine width="92%" />
                      <GhostLine width="60%" />
                    </div>
                  }
                  modalTitle="About you"
                  modalDescription="A short bio shown on your public profile."
                  modal={
                    <AboutEditor
                      initial={p?.aboutMe ?? ""}
                      onSave={(v) => handleProfileUpdate({ aboutMe: v })}
                    />
                  }
                />
              ) : null}

              {skills.length > 0 ? (
                <Section title="Skills">
                  <div className="flex flex-wrap gap-1.5">
                    {skills.map((skill) => (
                      <Badge key={skill} variant="secondary">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                </Section>
              ) : isOwnProfile ? (
                <AddPlaceholder
                  title="Skills"
                  cta="Show what you know"
                  tab="public"
                  preview={
                    <div className="flex flex-wrap gap-1.5">
                      <GhostChip width={56} />
                      <GhostChip width={72} />
                      <GhostChip width={48} />
                      <GhostChip width={64} />
                    </div>
                  }
                  modalTitle="Your skills"
                  modalDescription="Tag the technologies and tools you work with."
                  modal={
                    <SkillsEditor
                      initial={skills}
                      onSave={async (s) => {
                        await updateExtended.mutateAsync({ skills: s });
                      }}
                    />
                  }
                />
              ) : null}

              {academic.branch || academic.college || academic.academicYear ? (
                <Section
                  title="Education"
                  icon={<GraduationCap className="size-4" />}
                >
                  {academic.college && (
                    <p className="text-foreground text-sm font-medium">
                      {academic.college}
                    </p>
                  )}
                  {academic.branch && (
                    <p className="text-muted-foreground mt-0.5 text-sm">
                      {academic.branch}
                    </p>
                  )}
                  <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-1 text-xs">
                    {academic.academicYear && (
                      <span className="text-muted-foreground">
                        Year {academic.academicYear}
                      </span>
                    )}
                    {canViewPrivate && academic.cgpa && (
                      <span className="text-muted-foreground">
                        · CGPA {academic.cgpa}
                      </span>
                    )}
                    {canViewPrivate && academic.section && (
                      <span className="text-muted-foreground">
                        · Section {academic.section}
                      </span>
                    )}
                  </div>
                </Section>
              ) : isOwnProfile ? (
                <AddPlaceholder
                  title="Education"
                  cta="Add your school"
                  tab="academic"
                  preview={
                    <div className="space-y-1.5">
                      <GhostLine width="80%" />
                      <GhostLine width="50%" />
                    </div>
                  }
                  modalTitle="Education"
                  modal={
                    <AcademicDetailsEditor
                      defaultEditing
                      academicDetails={
                        (academic as Record<string, string>) ?? {}
                      }
                      onUpdate={async (data) => {
                        await handleProfileUpdate(data);
                      }}
                    />
                  }
                />
              ) : null}

              {Object.values(professional).some(Boolean) ? (
                <Section title="Coding profiles">
                  <div className="-m-1 flex flex-wrap">
                    {Object.entries(professional).map(([key, handle]) => {
                      if (!handle) return null;
                      const meta = PLATFORM_ICONS[key];
                      if (!meta) return null;
                      const Icon = meta.icon;
                      return (
                        <a
                          key={key}
                          href={meta.url(handle)}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`${meta.label}: @${handle}`}
                          className="hover:bg-muted/60 m-1 flex items-center gap-2 rounded-lg border px-2.5 py-1.5 transition-colors"
                        >
                          <Icon className={cn("size-4", meta.color)} />
                          <span className="text-foreground text-xs font-medium">
                            {meta.label}
                          </span>
                        </a>
                      );
                    })}
                  </div>
                </Section>
              ) : isOwnProfile ? (
                <AddPlaceholder
                  title="Coding profiles"
                  cta="Show your contest cred"
                  tab="professional"
                  preview={
                    <div className="flex flex-wrap gap-1.5">
                      <div className="bg-muted h-7 w-20 rounded-md" />
                      <div className="bg-muted h-7 w-24 rounded-md" />
                      <div className="bg-muted h-7 w-20 rounded-md" />
                    </div>
                  }
                  modalTitle="Coding profiles"
                  modal={
                    <ProfessionalProfilesEditor
                      defaultEditing
                      professionalProfiles={
                        (professional as Record<string, string>) ?? {}
                      }
                      onUpdate={async (data) => {
                        await handleProfileUpdate(data);
                      }}
                    />
                  }
                />
              ) : null}

              {Object.values(social).some(Boolean) ? (
                <Section title="Links">
                  <div className="space-y-1.5">
                    {social.linkedin && (
                      <SocialRow
                        href={social.linkedin}
                        icon={<Linkedin className="size-4" />}
                        label="LinkedIn"
                      />
                    )}
                    {social.twitter && (
                      <SocialRow
                        href={social.twitter}
                        icon={<Twitter className="size-4" />}
                        label="Twitter"
                      />
                    )}
                    {social.website && (
                      <SocialRow
                        href={social.website}
                        icon={<Globe className="size-4" />}
                        label="Website"
                      />
                    )}
                    {social.facebook && (
                      <SocialRow
                        href={social.facebook}
                        icon={<ExternalLink className="size-4" />}
                        label="Facebook"
                      />
                    )}
                  </div>
                </Section>
              ) : isOwnProfile ? (
                <AddPlaceholder
                  title="Links"
                  cta="Connect your socials"
                  tab="social"
                  preview={
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Linkedin className="text-muted-foreground/50 size-4" />
                        <GhostLine width={80} />
                      </div>
                      <div className="flex items-center gap-2">
                        <Globe className="text-muted-foreground/50 size-4" />
                        <GhostLine width={60} />
                      </div>
                    </div>
                  }
                  modalTitle="Social links"
                  modal={
                    <SocialLinksEditor
                      defaultEditing
                      socialLinks={(social as Record<string, string>) ?? {}}
                      onUpdate={async (data) => {
                        await handleProfileUpdate(data);
                      }}
                    />
                  }
                />
              ) : null}

              {(p?.hobbies ?? []).length > 0 && (
                <Section title="Interests">
                  <div className="flex flex-wrap gap-1.5">
                    {(p?.hobbies ?? []).map((h) => (
                      <Badge key={h} variant="secondary">
                        {h}
                      </Badge>
                    ))}
                  </div>
                </Section>
              )}
            </aside>
          )}

          <div className="min-w-0 space-y-4">
            {!hasSidebar && p?.aboutMe && (
              <Section title="About">
                <p className="text-foreground text-sm leading-relaxed whitespace-pre-wrap">
                  {p.aboutMe}
                </p>
              </Section>
            )}

            {(profile.activityHeatmap?.length ?? 0) > 0 && (
              <Section
                title={
                  profile.role === "STUDENT"
                    ? "Submission activity"
                    : "Evaluation activity"
                }
                icon={<Sparkles className="size-4" />}
              >
                <ActivityHeatmap
                  data={profile.activityHeatmap ?? []}
                  label={
                    profile.role === "STUDENT" ? "submissions" : "evaluations"
                  }
                />
              </Section>
            )}

            {projects.length > 0 ? (
              <Section
                title="Projects"
                icon={<FolderOpen className="size-4" />}
                count={projects.length}
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  {projects.map((proj, i) => (
                    <ProjectCard key={i} project={proj} />
                  ))}
                </div>
              </Section>
            ) : isOwnProfile ? (
              <AddPlaceholder
                title="Projects"
                cta="Showcase what you've built"
                tab="projects"
                preview={
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[0, 1].map((i) => (
                      <div
                        key={i}
                        className="space-y-1.5 rounded-lg border p-3"
                      >
                        <GhostLine width="60%" />
                        <GhostLine width="100%" />
                        <GhostLine width="80%" />
                        <div className="flex gap-1 pt-1">
                          <div className="bg-muted h-4 w-10 rounded" />
                          <div className="bg-muted h-4 w-12 rounded" />
                        </div>
                      </div>
                    ))}
                  </div>
                }
                modalTitle="Projects"
                modalDescription="Showcase your work. Projects appear on your public profile."
                modalWide
                modal={
                  <ProjectsEditor
                    initial={projects as any}
                    onSave={async (next) => {
                      await updateProfileMutation.mutateAsync({
                        profile: {
                          metadata: {
                            ...((p?.metadata as object) ?? {}),
                            projects: next,
                          },
                        },
                      });
                    }}
                  />
                }
              />
            ) : null}

            {experiences.length > 0 ? (
              <Section
                title="Experience"
                icon={<Briefcase className="size-4" />}
              >
                <div className="space-y-4">
                  {experiences.map((exp, i) => (
                    <ExperienceItem
                      key={i}
                      exp={exp}
                      isLast={i === experiences.length - 1}
                    />
                  ))}
                </div>
              </Section>
            ) : isOwnProfile ? (
              <AddPlaceholder
                title="Experience"
                cta="Add work experience"
                tab="experience"
                preview={
                  <div className="flex gap-3">
                    <div className="bg-muted size-9 shrink-0 rounded-lg" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <GhostLine width="50%" />
                      <GhostLine width="35%" />
                      <GhostLine width="65%" />
                    </div>
                  </div>
                }
                modalTitle="Work experience"
                modal={
                  <ExperienceEditor
                    defaultEditing
                    experiences={experiences as Array<Record<string, any>>}
                    onUpdate={async (data) => {
                      await handleProfileUpdate(data);
                    }}
                  />
                }
              />
            ) : null}

            {(taughtCourses.length > 0 || enrolledCourses.length > 0) && (
              <Section
                title="Courses"
                icon={<BookOpen className="size-4" />}
                count={taughtCourses.length + enrolledCourses.length}
              >
                <div className="grid gap-2 sm:grid-cols-2">
                  {taughtCourses.map((c, i) => (
                    <CourseRow
                      key={`t-${i}`}
                      id={c.id}
                      title={c.title}
                      image={c.image}
                      subtitle="Instructor"
                    />
                  ))}
                  {enrolledCourses.map((eu, i) => (
                    <CourseRow
                      key={`e-${i}`}
                      id={eu.course!.id}
                      title={eu.course!.title}
                      image={eu.course!.image}
                      subtitle={`Since ${format(new Date(eu.startDate), "MMM yyyy")}`}
                    />
                  ))}
                </div>
              </Section>
            )}

            {!isOwnProfile &&
              projects.length === 0 &&
              experiences.length === 0 &&
              taughtCourses.length === 0 &&
              enrolledCourses.length === 0 &&
              (profile.activityHeatmap?.length ?? 0) === 0 && (
                <div className="bg-card rounded-xl border shadow-xs">
                  <EmptyState
                    icon={<Sparkles />}
                    title="Nothing to showcase yet"
                    description={`${profile.name} hasn't added portfolio details yet.`}
                  />
                </div>
              )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({
  title,
  icon,
  count,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-card min-w-0 rounded-xl border p-4 shadow-xs sm:p-5">
      <div className="mb-3 flex items-center gap-2">
        {icon && <span className="text-muted-foreground">{icon}</span>}
        <h2 className="text-foreground text-base font-semibold">{title}</h2>
        {typeof count === "number" && (
          <Badge variant="muted" className="tabular-nums">
            {count}
          </Badge>
        )}
      </div>
      {children}
    </section>
  );
}

function PrivateStatsBanner({
  stats,
}: {
  stats: NonNullable<Profile["stats"]>;
}) {
  const items: Array<{ label: string; value: string }> = [
    { label: "Points", value: String(stats.totalPoints) },
    { label: "Submissions", value: String(stats.totalSubmissions) },
    { label: "Evaluated", value: String(stats.assignmentsEvaluated) },
  ];
  if (stats.attendancePercentage !== null) {
    items.push({
      label: "Attendance",
      value: `${stats.attendancePercentage}%`,
    });
  }
  return (
    <div className="bg-card mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3 sm:px-5">
      <div className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
        <Lock className="size-3.5" />
        Private · only visible to you
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        {items.map((it) => (
          <div key={it.label} className="flex items-baseline gap-1.5">
            <span className="text-foreground font-mono text-base font-semibold tabular-nums">
              {it.value}
            </span>
            <span className="text-muted-foreground text-xs">{it.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PrivateInstructorStatsBanner({
  stats,
}: {
  stats: NonNullable<Profile["instructorStats"]>;
}) {
  const items = [
    { label: "Students", value: stats.totalStudents },
    { label: "Courses", value: stats.totalCourses },
    { label: "Assignments", value: stats.totalAssignments },
  ];
  return (
    <div className="bg-card mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3 sm:px-5">
      <div className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
        <Lock className="size-3.5" />
        Private · only visible to you
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        {items.map((it) => (
          <div key={it.label} className="flex items-baseline gap-1.5">
            <span className="text-foreground font-mono text-base font-semibold tabular-nums">
              {it.value}
            </span>
            <span className="text-muted-foreground text-xs">{it.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function CourseRow({
  id,
  title,
  image,
  subtitle,
}: {
  id: string;
  title: string;
  image: string | null;
  subtitle: string;
}) {
  const [error, setError] = useState(false);
  return (
    <Link
      href={`/courses/detail?id=${id}`}
      className="hover:border-foreground/20 flex items-center gap-3 rounded-lg border p-2.5 transition-[border-color,box-shadow] hover:shadow-sm"
    >
      {image && !error ? (
        <img
          src={image}
          alt={title}
          width={36}
          height={36}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setError(true)}
          className="size-9 shrink-0 rounded-lg object-cover"
        />
      ) : (
        <div className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
          <BookOpen className="size-4" />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-foreground truncate text-sm font-medium">{title}</p>
        <p className="text-muted-foreground truncate text-xs">{subtitle}</p>
      </div>
    </Link>
  );
}

function ProjectCard({ project }: { project: Project }) {
  const content = (
    <div className="hover:border-foreground/20 flex h-full flex-col rounded-lg border p-4 transition-[border-color,box-shadow] hover:shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="text-foreground text-sm font-semibold">
          {project.title ?? "Untitled project"}
        </p>
        {project.url && (
          <Link2 className="text-muted-foreground size-4 shrink-0" />
        )}
      </div>
      {project.description && (
        <p className="text-muted-foreground mt-1.5 line-clamp-3 text-sm">
          {project.description}
        </p>
      )}
      {project.techStack && project.techStack.length > 0 && (
        <div className="mt-auto flex flex-wrap gap-1 pt-3">
          {project.techStack.map((tech) => (
            <Badge key={tech} variant="muted">
              {tech}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );

  if (project.url) {
    return (
      <a
        href={project.url}
        target="_blank"
        rel="noopener noreferrer"
        className="block h-full"
      >
        {content}
      </a>
    );
  }
  return content;
}

function ExperienceItem({ exp, isLast }: { exp: Experience; isLast: boolean }) {
  const start = exp.startDate ? new Date(exp.startDate) : null;
  const end = exp.endDate ? new Date(exp.endDate) : null;
  const now = new Date();

  let duration = "";
  if (start) {
    const endDate = end ?? now;
    const months = differenceInMonths(endDate, start);
    if (months < 12) {
      duration = `${months} mo`;
    } else {
      const years = differenceInYears(endDate, start);
      const remainingMonths = months - years * 12;
      duration =
        remainingMonths > 0
          ? `${years} yr ${remainingMonths} mo`
          : `${years} yr`;
    }
  }

  return (
    <div className="flex gap-3">
      <div className="flex shrink-0 flex-col items-center">
        <div className="bg-primary/10 text-primary grid size-9 place-items-center rounded-lg">
          <Briefcase className="size-4" />
        </div>
        {!isLast && <div className="bg-border mt-1 w-px flex-1" />}
      </div>
      <div className="min-w-0 flex-1 pb-1">
        <p className="text-foreground text-sm font-semibold">
          {exp.role ?? "Role"}
        </p>
        <p className="text-muted-foreground text-sm">{exp.company}</p>
        <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-2 text-xs">
          {start && (
            <span>
              {format(start, "MMM yyyy")} –{" "}
              {end ? format(end, "MMM yyyy") : "Present"}
              {duration && ` · ${duration}`}
            </span>
          )}
          {(exp.workCity || exp.workLocation) && (
            <span>· {exp.workCity ?? exp.workLocation}</span>
          )}
        </div>
      </div>
    </div>
  );
}

function ActivityHeatmap({
  data,
  label,
}: {
  data: ActivityDay[];
  label: string;
}) {
  const [hover, setHover] = useState<{
    date: Date;
    count: number;
    left: number;
    top: number;
  } | null>(null);

  const counts = new Map(data.map((d) => [d.date, d.count]));
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const yearAgo = new Date(today);
  yearAgo.setDate(yearAgo.getDate() - 364);

  const start = new Date(yearAgo);
  while (start.getDay() !== 0) start.setDate(start.getDate() - 1);

  const weeks: Array<Array<{ date: Date; count: number; inRange: boolean }>> =
    [];
  const cursor = new Date(start);

  while (cursor <= today) {
    const week: Array<{ date: Date; count: number; inRange: boolean }> = [];
    for (let d = 0; d < 7; d++) {
      const day = new Date(cursor);
      const inRange = day >= yearAgo && day <= today;
      const key = day.toISOString().slice(0, 10);
      week.push({ date: day, count: counts.get(key) ?? 0, inRange });
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(week);
  }

  const total = data.reduce((s, d) => s + d.count, 0);
  const activeDays = data.filter((d) => d.count > 0).length;
  const max = Math.max(1, ...data.map((d) => d.count));

  const longestStreak = (() => {
    let best = 0;
    let curr = 0;
    for (const week of weeks) {
      for (const d of week) {
        if (!d.inRange) continue;
        if (d.count > 0) {
          curr += 1;
          best = Math.max(best, curr);
        } else {
          curr = 0;
        }
      }
    }
    return best;
  })();

  const colorFor = (count: number) => {
    if (count === 0) return "bg-muted";
    const ratio = count / max;
    if (ratio <= 0.25) return "bg-success/25";
    if (ratio <= 0.5) return "bg-success/50";
    if (ratio <= 0.75) return "bg-success/75";
    return "bg-success";
  };

  const allMonthStarts: Array<{ index: number; label: string }> = [];
  let lastMonth = -1;
  weeks.forEach((week, i) => {
    const firstInRange = week.find((d) => d.inRange);
    if (!firstInRange) return;
    const m = firstInRange.date.getMonth();
    if (m !== lastMonth) {
      allMonthStarts.push({
        index: i,
        label: firstInRange.date.toLocaleDateString("en-US", {
          month: "short",
        }),
      });
      lastMonth = m;
    }
  });
  // Drop a month label if there isn't enough space before the next one.
  const monthLabels = allMonthStarts.filter((m, i) => {
    const next = allMonthStarts[i + 1];
    return !next || next.index - m.index >= 3;
  });

  const totalCols = weeks.length;
  const singularLabel = label.replace(/s$/, "");

  return (
    <div className="w-full">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-4 gap-y-1 sm:mb-4 sm:gap-x-5">
        <p className="text-foreground text-sm">
          <span className="text-base font-semibold tabular-nums">{total}</span>{" "}
          <span className="text-muted-foreground">
            {label} in the last year
          </span>
        </p>
        <p className="text-muted-foreground text-xs">
          <span className="text-foreground font-semibold tabular-nums">
            {activeDays}
          </span>{" "}
          active days
        </p>
        {longestStreak > 1 && (
          <p className="text-muted-foreground text-xs">
            <span className="text-foreground font-semibold tabular-nums">
              {longestStreak}
            </span>{" "}
            day streak
          </p>
        )}
      </div>

      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <div
          data-heatmap
          className="relative min-w-[640px] sm:w-full sm:min-w-0"
        >
          <div className="flex w-full items-stretch gap-2">
            <div className="text-muted-foreground flex w-7 shrink-0 flex-col justify-around pt-5 text-xs">
              <span>Mon</span>
              <span>Wed</span>
              <span>Fri</span>
            </div>

            <div className="min-w-0 flex-1">
              <div
                className="relative mb-1 grid h-4 w-full"
                style={{
                  gridTemplateColumns: `repeat(${totalCols}, minmax(0, 1fr))`,
                  columnGap: "3px",
                }}
              >
                {weeks.map((_, i) => {
                  const m = monthLabels.find((ml) => ml.index === i);
                  return (
                    <span
                      key={i}
                      className="text-muted-foreground overflow-visible text-xs leading-4 whitespace-nowrap"
                    >
                      {m?.label ?? ""}
                    </span>
                  );
                })}
              </div>

              <div
                className="grid w-full"
                style={{
                  gridTemplateColumns: `repeat(${totalCols}, minmax(0, 1fr))`,
                  columnGap: "3px",
                }}
              >
                {weeks.map((week, wi) => (
                  <div key={wi} className="grid grid-rows-7 gap-[3px]">
                    {week.map((day, di) => (
                      <div
                        key={di}
                        onMouseEnter={(e) => {
                          if (!day.inRange || day.count === 0) return;
                          const cell = e.currentTarget;
                          const wrapper = cell.closest(
                            "[data-heatmap]",
                          ) as HTMLElement | null;
                          if (!wrapper) return;
                          const cellRect = cell.getBoundingClientRect();
                          const wrapperRect = wrapper.getBoundingClientRect();
                          setHover({
                            date: day.date,
                            count: day.count,
                            left:
                              cellRect.left -
                              wrapperRect.left +
                              cellRect.width / 2,
                            top: cellRect.top - wrapperRect.top,
                          });
                        }}
                        onMouseLeave={() => setHover(null)}
                        className={cn(
                          "aspect-square rounded-[2px]",
                          day.inRange ? colorFor(day.count) : "bg-transparent",
                          day.inRange &&
                            day.count > 0 &&
                            "hover:ring-foreground/50 hover:ring-1",
                        )}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="pointer-events-none absolute inset-0">
            {hover && (
              <div
                className="bg-foreground text-background absolute z-20 -translate-x-1/2 -translate-y-full rounded-md px-2 py-1 text-xs whitespace-nowrap shadow-md"
                style={{ left: hover.left, top: hover.top - 6 }}
              >
                <span className="font-semibold tabular-nums">
                  {hover.count}
                </span>{" "}
                {hover.count === 1 ? singularLabel : label} ·{" "}
                {hover.date.toLocaleDateString("en-US", {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="text-muted-foreground mt-3 flex items-center justify-end gap-1.5 text-xs">
        <span>Less</span>
        <div className="bg-muted size-2.5 rounded-[2px]" />
        <div className="bg-success/25 size-2.5 rounded-[2px]" />
        <div className="bg-success/50 size-2.5 rounded-[2px]" />
        <div className="bg-success/75 size-2.5 rounded-[2px]" />
        <div className="bg-success size-2.5 rounded-[2px]" />
        <span>More</span>
      </div>
    </div>
  );
}

function PlaceholderShell({
  title,
  cta,
  preview,
  className,
}: {
  title: string;
  cta: string;
  preview: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "group-hover:border-foreground/30 group-hover:bg-muted/40 rounded-xl border border-dashed p-4 text-left transition-colors sm:p-5",
        className,
      )}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h2 className="text-muted-foreground group-hover:text-foreground text-base font-semibold transition-colors">
          {title}
        </h2>
        <span className="text-muted-foreground group-hover:text-foreground bg-muted grid size-6 shrink-0 place-items-center rounded-full transition-colors">
          <Plus className="size-3.5" />
        </span>
      </div>
      <div className="opacity-70">{preview}</div>
      <p className="text-primary mt-3 text-xs font-medium underline-offset-4 group-hover:underline">
        {cta}
      </p>
    </div>
  );
}

function AddPlaceholder({
  title,
  cta,
  tab,
  preview,
  className,
  modal,
  modalTitle,
  modalDescription,
  modalWide,
}: {
  title: string;
  cta: string;
  tab: string;
  preview: React.ReactNode;
  className?: string;
  modal?: React.ReactNode;
  modalTitle?: string;
  modalDescription?: string;
  modalWide?: boolean;
}) {
  if (modal) {
    return (
      <Dialog>
        <DialogTrigger asChild>
          <button
            type="button"
            className="group focus-visible:ring-ring block w-full cursor-pointer rounded-xl text-left focus-visible:ring-2 focus-visible:outline-none"
          >
            <PlaceholderShell
              title={title}
              cta={cta}
              preview={preview}
              className={className}
            />
          </button>
        </DialogTrigger>
        <DialogContent
          className={cn(
            "max-h-[85vh] overflow-y-auto",
            modalWide ? "sm:max-w-2xl" : "sm:max-w-lg",
          )}
        >
          <DialogHeader>
            <DialogTitle>{modalTitle ?? title}</DialogTitle>
            {modalDescription && (
              <DialogDescription>{modalDescription}</DialogDescription>
            )}
          </DialogHeader>
          {modal}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Link
      href={`/profile?tab=${tab}`}
      className="group block cursor-pointer rounded-xl"
    >
      <PlaceholderShell
        title={title}
        cta={cta}
        preview={preview}
        className={className}
      />
    </Link>
  );
}

function AboutEditor({
  initial,
  onSave,
}: {
  initial: string;
  onSave: (value: string) => Promise<void> | void;
}) {
  const [value, setValue] = useState(initial);
  const [saving, setSaving] = useState(false);
  return (
    <div className="space-y-4">
      <Textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Write a short bio about yourself, your interests, what you're learning…"
        rows={6}
        maxLength={500}
        className="resize-none"
      />
      <p className="text-muted-foreground text-right text-xs tabular-nums">
        {value.length}/500
      </p>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline">Cancel</Button>
        </DialogClose>
        <DialogClose asChild>
          <Button
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              await onSave(value.trim());
              setSaving(false);
            }}
          >
            {saving ? "Saving…" : "Save"}
          </Button>
        </DialogClose>
      </DialogFooter>
    </div>
  );
}

function SkillsEditor({
  initial,
  onSave,
}: {
  initial: string[];
  onSave: (skills: string[]) => Promise<void> | void;
}) {
  const [skills, setSkills] = useState<string[]>(initial);
  const [input, setInput] = useState("");
  const [saving, setSaving] = useState(false);

  const add = () => {
    const v = input.trim();
    if (!v || skills.includes(v) || skills.length >= 30) return;
    setSkills([...skills, v]);
    setInput("");
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="e.g. React, Python, Figma"
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add();
            }
          }}
        />
        <Button variant="outline" onClick={add} disabled={!input.trim()}>
          Add
        </Button>
      </div>
      {skills.length === 0 ? (
        <p className="text-muted-foreground text-xs">
          Press Enter or comma to add a skill. Add up to 30.
        </p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {skills.map((s) => (
            <Badge key={s} variant="secondary" className="pr-1">
              {s}
              <button
                type="button"
                aria-label={`Remove ${s}`}
                onClick={() => setSkills(skills.filter((x) => x !== s))}
                className="text-muted-foreground hover:bg-destructive/12 hover:text-destructive grid size-4 cursor-pointer place-items-center rounded-sm transition-colors"
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline">Cancel</Button>
        </DialogClose>
        <DialogClose asChild>
          <Button
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              await onSave(skills);
              setSaving(false);
            }}
          >
            {saving ? "Saving…" : "Save"}
          </Button>
        </DialogClose>
      </DialogFooter>
    </div>
  );
}

function GhostChip({ width = 60 }: { width?: number }) {
  return (
    <div className="bg-muted h-6 rounded-md" style={{ width: `${width}px` }} />
  );
}

function GhostLine({ width = "100%" }: { width?: string | number }) {
  return (
    <div
      className="bg-muted h-2.5 rounded"
      style={{ width: typeof width === "number" ? `${width}px` : width }}
    />
  );
}

function SocialRow({
  href,
  icon,
  label,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-foreground hover:text-primary flex items-center gap-2 text-sm font-medium transition-colors"
    >
      <span className="text-muted-foreground">{icon}</span>
      {label}
      <ExternalLink className="text-muted-foreground ml-auto size-3.5" />
    </a>
  );
}
