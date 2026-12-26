"use client";

import { useRef, useState } from "react";

import { FileType } from "@tutly/db/browser";
import { Button } from "@tutly/ui/button";
import { Panel } from "@tutly/ui/panel";
import { toast } from "@tutly/ui/toast";

import { TextField } from "@/components/auth/fields";
import { CollegeMark } from "@/components/auth/WayIn";
import { useFileUpload } from "@/components/useFileUpload";
import type { RouterOutputs } from "@/trpc/react";
import { api } from "@/trpc/react";
import { useSettingsSaved } from "./use-settings-saved";

const SMALLEST = 200;
const PICTURES = ["png", "jpg", "jpeg", "webp"];

async function isLargeEnough(file: File) {
  const picture = await createImageBitmap(file).catch(() => null);
  const isLarge =
    !!picture && Math.min(picture.width, picture.height) >= SMALLEST;
  picture?.close();
  return isLarge;
}

/** `id` is left out while the logo stays as it is, and null without one. */
interface Logo {
  id?: string | null;
  src: string | null;
}

export function CollegeForm({
  settings,
}: {
  settings: RouterOutputs["college"]["settings"];
}) {
  const [name, setName] = useState(settings.name);
  const [office, setOffice] = useState(settings.contactEmail ?? "");
  const [signer, setSigner] = useState(settings.certificateSigner ?? "");
  const [logo, setLogo] = useState<Logo>({ src: settings.logo });
  const [problem, setProblem] = useState<{
    name?: string;
    office?: string;
    signer?: string;
    logo?: string;
  }>({});
  const input = useRef<HTMLInputElement>(null);
  const { uploadFile, isUploading } = useFileUpload({
    fileType: FileType.AVATAR,
    allowedExtensions: PICTURES,
  });
  const onSaved = useSettingsSaved();
  const save = api.college.update.useMutation({
    onSuccess: async () => {
      setLogo(({ src }) => ({ src }));
      toast.saved("College");
      await onSaved();
    },
    onError: (error) => toast.failed("save the college", error),
  });

  const chooseLogo = async (file: File) => {
    if (!(await isLargeEnough(file))) {
      setProblem({
        ...problem,
        logo: `Choose a picture of at least ${SMALLEST} pixels, as PNG or JPG.`,
      });
      return;
    }
    setProblem({ ...problem, logo: undefined });
    const uploaded = await uploadFile(file);
    if (uploaded) setLogo({ id: uploaded.id, src: uploaded.publicUrl });
  };

  const submit = () => {
    const contactEmail = office.trim() || null;
    const certificateSigner = signer.trim() || null;
    const wrong = {
      name:
        name.trim().length < 2 ? "Type the name of the college." : undefined,
      office:
        contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)
          ? "This is not an email address."
          : undefined,
      signer:
        certificateSigner?.length === 1 ? "Type the whole name." : undefined,
    };
    setProblem(wrong);
    if (wrong.name ?? wrong.office ?? wrong.signer) return;
    save.mutate({
      name: name.trim(),
      contactEmail,
      certificateSigner,
      logoFileId: logo.id,
    });
  };

  const [address] = settings.addresses;
  return (
    <form
      noValidate
      className="mt-7 lg:grid lg:grid-cols-[minmax(0,1fr)_19.5rem] lg:items-start lg:gap-10"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="grid gap-6">
        <div>
          <p className="text-[0.90625rem] font-semibold">Logo</p>
          <div className="mt-2.5 flex items-center gap-4.5">
            <CollegeMark logo={logo.src} className="size-18" />
            <div className="min-w-0 flex-1">
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isUploading}
                  onClick={() => input.current?.click()}
                >
                  {logo.src ? "Edit" : "Add"}
                </Button>
                {logo.src && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isUploading}
                    onClick={() => setLogo({ id: null, src: null })}
                  >
                    Delete
                  </Button>
                )}
              </div>
              <p
                role={problem.logo ? "alert" : undefined}
                className={`text-small mt-2 max-w-100 ${problem.logo ? "text-danger" : "text-muted-foreground"}`}
              >
                {problem.logo ??
                  `Square, at least ${SMALLEST} pixels. It stands in the menu, on the sign-in page and on certificates.`}
              </p>
              <input
                ref={input}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                aria-label="Logo"
                hidden
                onChange={(event) => {
                  const [file] = event.target.files ?? [];
                  event.target.value = "";
                  if (file) void chooseLogo(file);
                }}
              />
            </div>
          </div>
        </div>
        <TextField
          label="Name"
          name="college"
          autoComplete="organization"
          value={name}
          maxLength={80}
          problem={problem.name}
          onChange={(event) => setName(event.target.value)}
        />
        <TextField
          label="Office"
          name="office"
          type="email"
          autoComplete="off"
          value={office}
          maxLength={200}
          problem={problem.office}
          note="The email address for people who cannot sign in. It stands on the sign-in pages."
          onChange={(event) => setOffice(event.target.value)}
        />
        <TextField
          label="Who signs certificates"
          name="signer"
          autoComplete="off"
          value={signer}
          maxLength={60}
          problem={problem.signer}
          note="Name and position. Left empty, a certificate names the instructor of the course. Certificates that students have already stay as they are."
          onChange={(event) => setSigner(event.target.value)}
        />
      </div>

      <Panel title="What students see" className="max-lg:mt-9">
        <div className="bg-background dark:bg-raised rounded-box grid justify-items-center px-5 py-5.5 text-center">
          <CollegeMark logo={logo.src} className="size-11.5" />
          <p className="mt-3 font-semibold text-balance">{name}</p>
          <p className="text-muted-foreground text-small">Sign in to Tutly</p>
          <span className="bg-panel rounded-chip mt-3.5 h-6.5 w-full" />
          <span className="bg-panel rounded-chip mt-1.75 h-6.5 w-full" />
          {address && (
            <p className="text-muted-foreground text-small mt-3.5 break-all">
              {address}
            </p>
          )}
        </div>
        <Button
          type="submit"
          className="mt-3.5 w-full"
          disabled={save.isPending || isUploading}
        >
          Save
        </Button>
      </Panel>
    </form>
  );
}
