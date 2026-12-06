"use client";

import { FileType } from "@tutly/db/browser";
import { useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  BookOpen,
  Briefcase,
  Camera,
  Check,
  CircleCheck,
  Copy,
  ExternalLink,
  Files,
  FolderOpen,
  Globe,
  Home,
  IdCard,
  Loader2,
  Mail,
  Phone,
  Sparkles,
  User as UserIcon,
  X,
} from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@tutly/ui/avatar";
import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { PageHeader } from "@tutly/ui/page-header";
import { Switch } from "@tutly/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@tutly/ui/tabs";
import { cn } from "@tutly/utils";
import { useFileUpload } from "@/components/useFileUpload";
import { api } from "@/trpc/react";
import type { RouterOutputs } from "@/trpc/react";
import Link from "next/link";

import AcademicDetails from "./AcademicDetails";
import Address from "./Address";
import BasicDetails from "./BasicDetails";
import Documents from "./Documents";
import Experience from "./Experience";
import PersonalDetails from "./PersonalDetails";
import ProfessionalProfiles from "./ProfessionalProfiles";
import { ProjectsEditor } from "./ProjectsEditor";
import SocialLinks from "./SocialLinks";

const TABS = [
  { value: "public", label: "Public profile", icon: Sparkles },
  { value: "basic", label: "Basic", icon: IdCard },
  { value: "personal", label: "Personal", icon: UserIcon },
  { value: "professional", label: "Professional", icon: Briefcase },
  { value: "address", label: "Address", icon: Home },
  { value: "academic", label: "Academic", icon: BookOpen },
  { value: "social", label: "Social", icon: Globe },
  { value: "experience", label: "Experience", icon: Briefcase },
  { value: "projects", label: "Projects", icon: FolderOpen },
  { value: "documents", label: "Documents", icon: Files },
];

function initials(name?: string) {
  if (!name) return "?";
  return name
    .split(/\s+/)
    .map((s) => s[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

interface CompletenessItem {
  label: string;
  done: boolean;
  points: number;
  tab?: string;
}

function computeCompleteness(opts: {
  avatar: string;
  headline: string;
  skills: string[];
  profile: any;
  projects: any[];
}): { percentage: number; items: CompletenessItem[] } {
  const { avatar, headline, skills, profile, projects } = opts;
  const items: CompletenessItem[] = [
    {
      label: "Profile photo",
      done: !!avatar && avatar !== "/placeholder.jpg",
      points: 15,
      tab: "basic",
    },
    { label: "Headline", done: !!headline?.trim(), points: 15, tab: "public" },
    {
      label: "About me",
      done: !!profile?.aboutMe?.trim(),
      points: 10,
      tab: "personal",
    },
    {
      label: "Skills (3+)",
      done: skills.length >= 3,
      points: 10,
      tab: "public",
    },
    {
      label: "Phone number",
      done: !!profile?.mobile?.trim(),
      points: 5,
      tab: "basic",
    },
    {
      label: "Academic details",
      done: !!(
        profile?.academicDetails?.college || profile?.academicDetails?.branch
      ),
      points: 10,
      tab: "academic",
    },
    {
      label: "Coding profiles",
      done: !!(
        profile?.professionalProfiles &&
        Object.values(profile.professionalProfiles).some(Boolean)
      ),
      points: 10,
      tab: "professional",
    },
    {
      label: "Social links",
      done: !!(
        profile?.socialLinks && Object.values(profile.socialLinks).some(Boolean)
      ),
      points: 5,
      tab: "social",
    },
    {
      label: "Experience",
      done: !!(profile?.experiences?.length > 0),
      points: 5,
      tab: "experience",
    },
    {
      label: "Portfolio project",
      done: projects.length > 0,
      points: 5,
      tab: "projects",
    },
    {
      label: "Date of birth",
      done: !!profile?.dateOfBirth,
      points: 5,
      tab: "personal",
    },
    {
      label: "Address",
      done: !!(profile?.address?.city || profile?.address?.state),
      points: 5,
      tab: "address",
    },
  ];
  const total = items.reduce((s, i) => s + i.points, 0);
  const earned = items.filter((i) => i.done).reduce((s, i) => s + i.points, 0);
  return { percentage: Math.round((earned / total) * 100), items };
}

type UserProfile = RouterOutputs["users"]["getUserProfile"];

export default function ProfilePage({
  userProfile,
}: {
  userProfile?: UserProfile;
}) {
  const [profile, setProfile] = useState(userProfile?.profile);
  const [avatar, setAvatar] = useState<string>(
    userProfile?.image ?? "/placeholder.jpg",
  );
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  // Active tab for controlled navigation from completeness hints + ?tab= query
  const [activeTab, setActiveTab] = useState(() => {
    if (typeof window === "undefined") return "public";
    const t = new URLSearchParams(window.location.search).get("tab");
    return t && TABS.some((x) => x.value === t) ? t : "public";
  });

  // Headline + skills state
  const [headline, setHeadline] = useState<string>(profile?.headline ?? "");
  const [skillsInput, setSkillsInput] = useState<string>("");
  const [skills, setSkills] = useState<string[]>(profile?.skills ?? []);
  const [isPublic, setIsPublic] = useState<boolean>(
    userProfile?.isProfilePublic ?? true,
  );
  const [copied, setCopied] = useState(false);

  // Projects state
  type Project = {
    title: string;
    description: string;
    url: string;
    techStack: string[];
  };
  const [projects, setProjects] = useState<Project[]>(
    (profile?.metadata as any)?.projects ?? [],
  );
  const [isSavingProjects, setIsSavingProjects] = useState(false);

  const copyProfileLink = () => {
    const url = `${window.location.origin}/u/${userProfile?.username}`;
    void navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      toast.success("Profile link copied!");
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const { mutate: updateExtended, isPending: isSavingExtended } =
    api.users.updateProfileExtended.useMutation({
      onSuccess: () => toast.success("Public profile saved"),
      onError: () => toast.error("Failed to save"),
    });

  const { mutate: updateMetadata } = api.users.updateUserProfile.useMutation({
    onSuccess: () => {
      toast.success("Projects saved");
      setIsSavingProjects(false);
    },
    onError: () => {
      toast.error("Failed to save projects");
      setIsSavingProjects(false);
    },
  });

  const saveProjectsList = async (next: typeof projects) => {
    setIsSavingProjects(true);
    updateMetadata({
      profile: {
        metadata: { ...((profile?.metadata as object) ?? {}), projects: next },
      },
    });
  };

  const { mutate: setProfilePublic } = api.users.setProfilePublic.useMutation({
    onSuccess: (data) => {
      setIsPublic(data.isProfilePublic);
      toast.success(
        data.isProfilePublic
          ? "Profile is now public"
          : "Profile is now private",
      );
    },
    onError: () => toast.error("Failed to update visibility"),
  });

  const handleAddSkill = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const val = skillsInput.trim().replace(/,$/, "");
      if (val && !skills.includes(val) && skills.length < 30) {
        setSkills((prev) => [...prev, val]);
      }
      setSkillsInput("");
    }
  };

  const removeSkill = (s: string) =>
    setSkills((prev) => prev.filter((x) => x !== s));

  const { mutate: updateProfile } = api.users.updateUserProfile.useMutation({
    onSuccess: (data) => {
      setProfile(data);
      toast.success("Profile updated");
    },
    onError: (error) => {
      toast.error(error.message || "Failed to update profile");
    },
  });

  const { mutate: updateAvatar } = api.users.updateUserAvatar.useMutation({
    onSuccess: () => {
      toast.success("Profile picture updated");
      router.refresh();
    },
    onError: (error) => {
      toast.error(error.message || "Failed to update profile picture");
    },
  });

  const { uploadFile } = useFileUpload({
    fileType: FileType.AVATAR,
    onUpload: async (file) => {
      if (!file?.publicUrl) return;
      setAvatar(file.publicUrl);
      updateAvatar({ avatar: file.publicUrl });
    },
  });

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    setIsUploading(true);
    try {
      const file = e.target.files[0];
      if (!file) return;
      await uploadFile(file);
    } catch (error) {
      console.error(error);
      toast.error("Failed to upload profile picture");
    } finally {
      setIsUploading(false);
    }
  };

  const handleUpdateProfile = async (updatedFields: any) => {
    try {
      updateProfile({ profile: updatedFields });
    } catch (error) {
      console.error(error);
    }
  };

  const name = userProfile?.name ?? userProfile?.username ?? "Profile";
  const email = userProfile?.email ?? "";
  const mobile = profile?.mobile ?? "";
  const role = userProfile?.role;

  const completeness = computeCompleteness({
    avatar,
    headline,
    skills,
    profile,
    projects,
  });
  const incomplete = completeness.items.filter((i) => !i.done);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Profile"
        description="Your details, public profile and documents."
        actions={
          <>
            <Button variant="outline" onClick={copyProfileLink}>
              {copied ? <Check className="text-success" /> : <Copy />}
              {copied ? "Copied" : "Copy link"}
            </Button>
            <Button asChild variant="outline">
              <Link href={`/u/${userProfile?.username}`} target="_blank">
                <ExternalLink />
                View profile
              </Link>
            </Button>
          </>
        }
      />

      <Card className="p-4 sm:p-5">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="group focus-visible:ring-ring ring-offset-background relative shrink-0 cursor-pointer rounded-full focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
            aria-label="Change profile picture"
          >
            <Avatar className="size-16 rounded-full border sm:size-20">
              <AvatarImage src={avatar} alt={name} />
              <AvatarFallback className="text-lg font-semibold">
                {initials(name)}
              </AvatarFallback>
            </Avatar>
            <span
              className={cn(
                "bg-foreground/60 text-background absolute inset-0 flex items-center justify-center rounded-full opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100",
                isUploading && "opacity-100",
              )}
            >
              {isUploading ? (
                <Loader2 className="size-5 animate-spin" />
              ) : (
                <Camera className="size-5" />
              )}
            </span>
            <span className="bg-card text-muted-foreground absolute -right-0.5 -bottom-0.5 grid size-6 place-items-center rounded-full border shadow-xs">
              <Camera className="size-3" />
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarChange}
              className="hidden"
            />
          </button>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-foreground truncate text-base font-semibold sm:text-lg">
                {name}
              </h2>
              {role && (
                <Badge variant="secondary" className="capitalize">
                  {role.toLowerCase().replace(/_/g, " ")}
                </Badge>
              )}
            </div>
            <div className="text-muted-foreground flex flex-col gap-x-4 gap-y-1 text-sm sm:flex-row sm:flex-wrap sm:items-center">
              {email && (
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <Mail className="size-4 shrink-0" />
                  <span className="truncate">{email}</span>
                </span>
              )}
              {mobile && (
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Phone className="size-4 shrink-0" />
                  {mobile}
                </span>
              )}
            </div>
          </div>
        </div>

        {completeness.percentage < 100 && (
          <div className="mt-4 border-t pt-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-foreground text-sm font-medium">
                Profile strength
              </span>
              <span className="text-foreground text-sm font-medium tabular-nums">
                {completeness.percentage}%
              </span>
            </div>
            <div className="bg-muted h-1.5 overflow-hidden rounded-full">
              <div
                className="bg-primary h-full rounded-full transition-[width] duration-300"
                style={{ width: `${completeness.percentage}%` }}
              />
            </div>
            {incomplete.length > 0 && (
              <p className="text-muted-foreground mt-2 text-xs">
                Next up:{" "}
                {incomplete.slice(0, 3).map((i, idx) => (
                  <span key={i.label}>
                    {idx > 0 && ", "}
                    {i.tab ? (
                      <button
                        type="button"
                        onClick={() => setActiveTab(i.tab!)}
                        className="text-primary cursor-pointer font-medium underline-offset-4 hover:underline"
                      >
                        {i.label}
                      </button>
                    ) : (
                      <span className="text-foreground font-medium">
                        {i.label}
                      </span>
                    )}
                  </span>
                ))}
                {incomplete.length > 3 && (
                  <span> +{incomplete.length - 3} more</span>
                )}
              </p>
            )}
          </div>
        )}
        {completeness.percentage === 100 && (
          <div className="text-success mt-4 flex items-center gap-2 border-t pt-4">
            <CircleCheck className="size-4" />
            <span className="text-sm font-medium">Profile complete</span>
          </div>
        )}
      </Card>

      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="flex min-w-0 flex-col gap-4"
      >
        <TabsList className="max-w-full [scrollbar-width:none] self-start [&::-webkit-scrollbar]:hidden">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <TabsTrigger key={t.value} value={t.value} className="gap-1.5">
                <Icon className="size-4" />
                {t.label}
              </TabsTrigger>
            );
          })}
        </TabsList>

        <TabsContent value="public" className="mt-0">
          <Card className="p-4 sm:p-5">
            <div className="space-y-4">
              <div>
                <h2 className="text-foreground text-base font-semibold">
                  Public profile
                </h2>
                <p className="text-muted-foreground mt-0.5 text-sm">
                  What people see when they open your profile link.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="profile-headline">Headline</Label>
                <Input
                  id="profile-headline"
                  placeholder="e.g. Full-stack developer · Open to work"
                  maxLength={120}
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                />
                <p className="text-muted-foreground text-xs">
                  A short line shown under your name.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="profile-skills">Skills</Label>
                {skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {skills.map((s) => (
                      <Badge key={s} variant="secondary" className="pr-1">
                        {s}
                        <button
                          type="button"
                          onClick={() => removeSkill(s)}
                          aria-label={`Remove ${s}`}
                          className="text-muted-foreground hover:bg-destructive/12 hover:text-destructive grid size-4 cursor-pointer place-items-center rounded-sm transition-colors"
                        >
                          <X className="size-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                )}
                <Input
                  id="profile-skills"
                  placeholder="React, Node.js, Python…"
                  value={skillsInput}
                  onChange={(e) => setSkillsInput(e.target.value)}
                  onKeyDown={handleAddSkill}
                  disabled={skills.length >= 30}
                />
                <p className="text-muted-foreground text-xs">
                  Press Enter or comma to add.{" "}
                  <span className="tabular-nums">{skills.length}/30</span>
                </p>
              </div>

              <div className="flex items-center gap-4 rounded-lg border p-4">
                <div className="min-w-0 flex-1">
                  <Label htmlFor="profile-visibility">Public profile</Label>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {isPublic
                      ? "Anyone with the link can view your profile."
                      : "Only you can view your profile."}
                  </p>
                </div>
                <Switch
                  id="profile-visibility"
                  checked={isPublic}
                  onCheckedChange={(checked) =>
                    setProfilePublic({ isPublic: checked })
                  }
                />
              </div>

              <Button
                className="w-full sm:w-auto"
                onClick={() => updateExtended({ headline, skills })}
                disabled={isSavingExtended}
              >
                {isSavingExtended ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="basic" className="mt-0">
          <Card className="p-4 sm:p-5">
            <BasicDetails
              defaultEditing={
                !profile?.mobile?.trim() &&
                !profile?.whatsapp?.trim() &&
                !profile?.gender?.trim()
              }
              email={userProfile?.email || ""}
              secondaryEmail={profile?.secondaryEmail || ""}
              mobile={profile?.mobile || ""}
              whatsapp={profile?.whatsapp || ""}
              gender={profile?.gender || ""}
              tshirtSize={profile?.tshirtSize || ""}
              onUpdate={handleUpdateProfile}
            />
          </Card>
        </TabsContent>

        <TabsContent value="personal" className="mt-0">
          <Card className="p-4 sm:p-5">
            <PersonalDetails
              defaultEditing={
                !profile?.aboutMe?.trim() &&
                !(profile?.hobbies?.length ?? 0) &&
                !profile?.dateOfBirth
              }
              dateOfBirth={profile?.dateOfBirth as Date}
              hobbies={profile?.hobbies || []}
              aboutMe={profile?.aboutMe || ""}
              onUpdate={handleUpdateProfile}
            />
          </Card>
        </TabsContent>

        <TabsContent value="professional" className="mt-0">
          <Card className="p-4 sm:p-5">
            <ProfessionalProfiles
              defaultEditing={
                !Object.values(
                  (profile?.professionalProfiles as Record<string, string>) ??
                    {},
                ).some(Boolean)
              }
              professionalProfiles={
                profile?.professionalProfiles as Record<string, string>
              }
              onUpdate={handleUpdateProfile}
            />
          </Card>
        </TabsContent>

        <TabsContent value="address" className="mt-0">
          <Card className="p-4 sm:p-5">
            <Address
              defaultEditing={
                !Object.values(
                  (profile?.address as Record<string, string>) ?? {},
                ).some(Boolean)
              }
              address={profile?.address as Record<string, string>}
              onUpdate={handleUpdateProfile}
            />
          </Card>
        </TabsContent>

        <TabsContent value="academic" className="mt-0">
          <Card className="p-4 sm:p-5">
            <AcademicDetails
              defaultEditing={
                !Object.values(
                  (profile?.academicDetails as Record<string, string>) ?? {},
                ).some(Boolean)
              }
              academicDetails={
                profile?.academicDetails as Record<string, string>
              }
              onUpdate={handleUpdateProfile}
            />
          </Card>
        </TabsContent>

        <TabsContent value="experience" className="mt-0">
          <Card className="p-4 sm:p-5">
            <Experience
              defaultEditing={
                !((profile?.experiences as any[] | undefined)?.length ?? 0)
              }
              experiences={profile?.experiences as Array<Record<string, any>>}
              onUpdate={handleUpdateProfile}
            />
          </Card>
        </TabsContent>

        <TabsContent value="social" className="mt-0">
          <Card className="p-4 sm:p-5">
            <SocialLinks
              defaultEditing={
                !Object.values(
                  (profile?.socialLinks as Record<string, string>) ?? {},
                ).some(Boolean)
              }
              socialLinks={profile?.socialLinks as Record<string, string>}
              onUpdate={handleUpdateProfile}
            />
          </Card>
        </TabsContent>

        <TabsContent value="projects" className="mt-0">
          <Card className="p-4 sm:p-5">
            <ProjectsEditor
              initial={projects}
              isSaving={isSavingProjects}
              onSave={async (next) => {
                setProjects(next);
                await saveProjectsList(next);
              }}
            />
          </Card>
        </TabsContent>

        <TabsContent value="documents" className="mt-0">
          <Card className="p-4 sm:p-5">
            <Documents
              documents={profile?.documents as Record<string, string>}
              onUpdate={handleUpdateProfile}
            />
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
