"use client";

import { useEffect, useState } from "react";
import { Bot, Check, X } from "lucide-react";

import { Button } from "@tutly/ui/button";

import { Navigate } from "@/components/auth/Navigate";
import { useAuthSession } from "@/components/auth/ProtectedShell";
import { CollegeMark, WayIn } from "@/components/auth/WayIn";
import PageLoader from "@/components/loader/PageLoader";
import { authClient } from "@/server/auth/client";

const SENTENCES: Record<string, string> = {
  profile: "See your name and your picture",
  email: "See your email address",
  offline_access: "Stay connected while you are away",
};

/** The website the answer goes to. A program on this device has none. */
function siteOf(redirect: string | null) {
  if (!redirect || !URL.canParse(redirect)) return null;
  const { protocol, hostname } = new URL(redirect);
  const isHere = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
  return protocol === "https:" && !isHere ? hostname : null;
}

export default function OAuthConsentPage() {
  const { user, isPending } = useAuthSession();
  const [query, setQuery] = useState<URLSearchParams | null>(null);
  const [clientName, setClientName] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  const [isFailed, setFailed] = useState(false);

  useEffect(() => {
    setQuery(new URLSearchParams(window.location.search));
  }, []);

  const clientId = query?.get("client_id") ?? null;

  useEffect(() => {
    if (!user || !clientId) return;
    void authClient.oauth2
      .publicClient({ query: { client_id: clientId } })
      .then(({ data }) => setClientName(data?.client_name ?? null));
  }, [user, clientId]);

  const answer = async (accept: boolean) => {
    setBusy(true);
    setFailed(false);
    const { error } = await authClient.oauth2
      .consent({ accept })
      .catch(() => ({ error: true }));
    if (!error) return;
    setFailed(true);
    setBusy(false);
  };

  if (isPending || !query) return <PageLoader />;
  if (!user) return <Navigate to={`/sign-in?${query.toString()}`} />;

  const sentences = (query.get("scope") ?? "")
    .split(" ")
    .flatMap((scope) => SENTENCES[scope] ?? []);
  const site = siteOf(query.get("redirect_uri"));

  return (
    <WayIn
      sign={
        <span className="flex">
          <span className="bg-panel rounded-box grid size-14 place-items-center">
            <Bot className="size-6" />
          </span>
          <CollegeMark className="ring-background -ml-2 ring-4" />
        </span>
      }
      title={`${clientName ?? "Another program"} wants to use your Tutly`}
      text={`You are signed in as ${user.name}.`}
      foot={
        <>
          {site && (
            <>
              After this you go to <b className="text-foreground">{site}</b>.
              Say no if you did not come from there.{" "}
            </>
          )}
          You can take it back at any time under Sign-in.
        </>
      }
    >
      <ul className="bg-panel rounded-panel text-body mb-2 grid gap-2.75 px-5 py-4.5">
        {[...sentences, "Do in Tutly what you can do yourself"].map(
          (sentence) => (
            <li key={sentence} className="flex gap-2.75">
              <Check className="text-muted-foreground mt-0.5 size-4.5 shrink-0" />
              {sentence}
            </li>
          ),
        )}
        <li className="flex gap-2.75">
          <X className="text-muted-foreground mt-0.5 size-4.5 shrink-0" />
          It never sees your password
        </li>
      </ul>
      {isFailed && (
        <p role="alert" className="text-danger text-[0.84375rem]">
          That did not work. Go back to the other program and start again.
        </p>
      )}
      <Button
        size="lg"
        className="w-full"
        disabled={isBusy}
        onClick={() => void answer(true)}
      >
        Allow
      </Button>
      <Button
        variant="secondary"
        size="lg"
        className="-mt-1.5 w-full"
        disabled={isBusy}
        onClick={() => void answer(false)}
      >
        No
      </Button>
    </WayIn>
  );
}
