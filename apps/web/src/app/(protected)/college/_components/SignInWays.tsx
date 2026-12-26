"use client";

import { useId } from "react";
import Image from "next/image";
import Link from "next/link";
import { KeyRound, UserPlus } from "lucide-react";

import type { ModuleName } from "@tutly/auth/modules";
import { Button } from "@tutly/ui/button";
import { Row, RowMark, Rows } from "@tutly/ui/row";
import { Section } from "@tutly/ui/section";
import { Switch } from "@tutly/ui/switch";

import { api } from "@/trpc/react";
import { useSwitch } from "./use-switch";

const SERVICES = [
  {
    id: "google",
    name: "google_sign_in",
    title: "Google",
    text: "Only for an email address that is already in Tutly",
  },
  {
    id: "github",
    name: "github_sign_in",
    title: "GitHub",
    text: "For programming courses",
  },
] as const;

export function SignInWays({
  modules,
}: {
  modules: Record<ModuleName, boolean>;
}) {
  const id = useId();
  const change = useSwitch();
  const google = api.featureFlags.isEnabled.useQuery({ key: "google_sign_in" });
  const github = api.featureFlags.isEnabled.useQuery({ key: "github_sign_in" });
  const isThere = { google: google.data, github: github.data };

  return (
    <div className="mt-7 max-w-205">
      <Section title="Ways to sign in" className="mt-0">
        <Rows>
          <Row
            lead={
              <RowMark>
                <KeyRound />
              </RowMark>
            }
            title="Roll number or email, and a password"
            facts="Always on"
          />
          {SERVICES.filter((service) => isThere[service.id]).map((service) => (
            <Row
              key={service.id}
              lead={
                <span className="bg-logo-tile rounded-item grid size-10 shrink-0 place-items-center">
                  <Image
                    src={`/integrations/${service.id}.png`}
                    alt=""
                    width={22}
                    height={22}
                  />
                </span>
              }
              title={
                <label htmlFor={`${id}-${service.id}`}>{service.title}</label>
              }
              facts={service.text}
            >
              <Switch
                id={`${id}-${service.id}`}
                checked={modules[service.name]}
                onCheckedChange={(isOn) => change(service.name, isOn)}
              />
            </Row>
          ))}
        </Rows>
      </Section>
      <Section title="New people">
        <Rows>
          <Row
            lead={
              <RowMark>
                <UserPlus />
              </RowMark>
            }
            title="Added by staff"
            facts="Nobody can make an account alone"
          >
            <Button asChild variant="secondary" size="sm">
              <Link href="/tutor/manage-users">Add people</Link>
            </Button>
          </Row>
        </Rows>
      </Section>
    </div>
  );
}
