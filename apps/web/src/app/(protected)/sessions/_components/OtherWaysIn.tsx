"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

import { Button } from "@tutly/ui/button";
import { Row, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";

import { authClient } from "@/server/auth/client";
import { api } from "@/trpc/react";
import { RowsSkeleton } from "./RowsSkeleton";

const SERVICES = [
  { id: "google", name: "Google" },
  { id: "github", name: "GitHub" },
] as const;

type Service = (typeof SERVICES)[number];

const linkProblem = (code: string) =>
  code.startsWith("email_doesn")
    ? "That account has another email address than yours here. Use the one with the same address."
    : code === "account_already_linked_to_different_user"
      ? "Somebody else here uses that account already."
      : "That did not work. Try again.";

export function OtherWaysIn({ isViewing }: { isViewing: boolean }) {
  const utils = api.useUtils();
  const google = api.featureFlags.isEnabled.useQuery({ key: "google_sign_in" });
  const github = api.featureFlags.isEnabled.useQuery({ key: "github_sign_in" });
  const query = api.users.getUserSessions.useQuery();
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();

  useEffect(() => {
    const url = new URL(window.location.href);
    const error = url.searchParams.get("error");
    if (!error) return;
    if (error !== "access_denied") setProblem(linkProblem(error));
    url.searchParams.delete("error");
    window.history.replaceState({}, "", url.toString());
  }, []);

  const run = async (
    call: () => Promise<{ error: unknown }>,
    sorry: string,
  ) => {
    setBusy(true);
    setProblem(undefined);
    const { error } = await call().catch(() => ({ error: true }));
    if (error) setProblem(sorry);
    await utils.users.getUserSessions.invalidate();
    setBusy(false);
  };

  const connect = ({ id }: Service) =>
    run(
      () =>
        authClient.linkSocial({
          provider: id,
          callbackURL: "/sessions",
          errorCallbackURL: "/sessions",
        }),
      linkProblem(""),
    );
  const remove = ({ id, name }: Service) =>
    run(
      () => authClient.unlinkAccount({ providerId: id }),
      `Not removed. Choose a password first, so that you can still get in without ${name}.`,
    );

  const isOn = { google: google.data, github: github.data };
  const accounts = query.data?.accounts ?? [];
  const isConnected = ({ id }: Service) =>
    accounts.some(({ providerId }) => providerId === id);
  const services = SERVICES.filter(
    (service) => Boolean(isOn[service.id]) || isConnected(service),
  );
  if (services.length === 0) return null;

  return (
    <Section title="Other ways in">
      {query.isLoading ? (
        <RowsSkeleton rows={services.length} />
      ) : (
        <Rows>
          {services.map((service) => (
            <Row
              key={service.id}
              lead={
                <span className="bg-logo-tile rounded-item grid size-10 place-items-center">
                  <Image
                    src={`/integrations/${service.id}.png`}
                    alt=""
                    width={22}
                    height={22}
                  />
                </span>
              }
              title={service.name}
              facts={isConnected(service) ? "Connected" : "Not connected"}
            >
              {!isViewing && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isBusy}
                  aria-label={`${isConnected(service) ? "Remove" : "Connect"} ${service.name}`}
                  onClick={() =>
                    void (isConnected(service)
                      ? remove(service)
                      : connect(service))
                  }
                >
                  {isConnected(service) ? "Remove" : "Connect"}
                </Button>
              )}
            </Row>
          ))}
        </Rows>
      )}
      {problem && (
        <p role="alert" className="text-danger text-small mt-1.5">
          {problem}
        </p>
      )}
    </Section>
  );
}
