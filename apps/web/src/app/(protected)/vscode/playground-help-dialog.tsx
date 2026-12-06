"use client";

import type { ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@tutly/ui/dialog";
import { Button } from "@tutly/ui/button";
import { Info, Chrome, ShieldAlert, Globe, ExternalLink } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@tutly/ui/tabs";

const linkClass =
  "text-primary font-medium underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none";

function Callout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="bg-muted/40 flex items-start gap-3 rounded-lg border p-4">
      <div className="bg-info/12 text-info grid size-9 shrink-0 place-items-center rounded-lg">
        <ShieldAlert className="size-5" />
      </div>
      <div className="min-w-0 space-y-1">
        <h3 className="text-foreground text-sm font-semibold">{title}</h3>
        <p className="text-muted-foreground text-sm leading-relaxed">
          {children}
        </p>
      </div>
    </div>
  );
}

function Steps({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-2">
      <h4 className="text-foreground text-sm font-semibold">
        Resolution steps
      </h4>
      <ol className="grid gap-2">{children}</ol>
    </div>
  );
}

function Step({ index, children }: { index: number; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3 rounded-lg border p-3">
      <span className="bg-muted text-muted-foreground grid size-6 shrink-0 place-items-center rounded-md text-xs font-medium tabular-nums">
        {index}
      </span>
      <span className="text-foreground min-w-0 text-sm">{children}</span>
    </li>
  );
}

export function PlaygroundHelpDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Troubleshooting help"
          className="text-muted-foreground hover:text-foreground size-8"
        >
          <Info />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Connection troubleshooting</DialogTitle>
          <DialogDescription>
            Follow these steps to resolve local connection issues.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="chrome" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="chrome" className="gap-2">
              <Chrome className="size-4" />
              Chrome / Edge
            </TabsTrigger>
            <TabsTrigger value="safari" className="gap-2">
              <Globe className="size-4" />
              Safari / Brave
            </TabsTrigger>
          </TabsList>

          <TabsContent value="chrome" className="mt-4 space-y-4">
            <Callout title="Local network access">
              Recent Chrome/Chromium updates may block{" "}
              <a
                href="https://developer.chrome.com/blog/local-network-access"
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                local network access
              </a>{" "}
              by default. This prevents Tutly Playgrounds from accessing your
              local development server.
            </Callout>

            <Steps>
              <Step index={1}>
                Open <strong>&quot;Site information&quot;</strong> in the URL
                bar (lock/tune icon)
              </Step>
              <Step index={2}>
                Make sure <strong>&quot;Local network access&quot;</strong> is
                enabled
              </Step>
              <Step index={3}>Reload the page</Step>
            </Steps>
          </TabsContent>

          <TabsContent value="safari" className="mt-4 space-y-4">
            <Callout title="Using Safari or Brave?">
              Safari and Brave block access to localhost by default. You need to
              install{" "}
              <a
                href="https://github.com/FiloSottile/mkcert"
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                mkcert
              </a>{" "}
              and generate a self-signed certificate.
            </Callout>

            <Steps>
              <Step index={1}>
                Follow the mkcert{" "}
                <a
                  href="https://github.com/FiloSottile/mkcert#installation"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkClass}
                >
                  installation steps
                </a>{" "}
                for your OS
              </Step>
              <Step index={2}>
                Run{" "}
                <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">
                  mkcert -install
                </code>{" "}
                in your terminal
              </Step>
              <Step index={3}>Restart your playground</Step>
            </Steps>

            <p className="bg-muted text-muted-foreground rounded-lg p-3 text-xs">
              <strong className="text-foreground">Note:</strong> On Brave you
              can just disable Brave Shields for this site.
            </p>
          </TabsContent>
        </Tabs>

        <DialogFooter className="text-muted-foreground items-center border-t pt-4 text-xs sm:justify-between">
          <span>Need more help? Chat with us.</span>
          <a
            href="https://docs.tutly.in/cli/installation"
            target="_blank"
            rel="noopener noreferrer"
            className={`${linkClass} inline-flex items-center gap-1`}
          >
            Documentation
            <ExternalLink className="size-3.5" />
          </a>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
