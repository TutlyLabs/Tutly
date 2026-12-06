"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Server, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@tutly/ui/badge";
import { Button } from "@tutly/ui/button";
import { Card } from "@tutly/ui/card";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { Textarea } from "@tutly/ui/textarea";
import { api } from "@/trpc/react";

export function WorkspaceProvidersIntegration() {
  const utils = api.useUtils();
  const connections = api.serviceConnections.list.useQuery();
  const createConnection = api.serviceConnections.create.useMutation({
    onSuccess: () => utils.serviceConnections.list.invalidate(),
  });
  const testConnection = api.serviceConnections.test.useMutation({
    onSuccess: () => utils.serviceConnections.list.invalidate(),
  });
  const deleteConnection = api.serviceConnections.delete.useMutation({
    onSuccess: () => utils.serviceConnections.list.invalidate(),
  });

  const [form, setForm] = useState({
    name: "Personal SSH runner",
    host: "",
    port: "22",
    username: "",
    workingDirectory: "",
    privateKey: "",
    passphrase: "",
  });

  const save = async () => {
    const result = await createConnection.mutateAsync({
      provider: "SSH",
      name: form.name,
      config: {
        host: form.host,
        port: Number(form.port) || 22,
        username: form.username,
        workingDirectory: form.workingDirectory,
      },
      privateKey: form.privateKey,
      passphrase: form.passphrase || undefined,
    });

    if (result.ok) {
      toast.success("SSH runner saved");
      setForm((value) => ({ ...value, privateKey: "", passphrase: "" }));
    } else {
      toast.error(result.message ?? "SSH runner needs attention");
    }
  };

  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-4 flex items-start gap-3">
        <div className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
          <Server className="size-4" />
        </div>
        <div className="min-w-0">
          <h2 className="text-foreground text-base font-semibold">
            Workspace providers
          </h2>
          <p className="text-muted-foreground text-sm">
            Add SSH runners for assignments that should not execute on a local
            machine.
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="ssh-name">Connection name</Label>
          <Input
            id="ssh-name"
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            placeholder="Connection name"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="ssh-host">Host</Label>
          <Input
            id="ssh-host"
            value={form.host}
            onChange={(event) => setForm({ ...form, host: event.target.value })}
            placeholder="ssh.example.com"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="ssh-port">Port</Label>
          <Input
            id="ssh-port"
            value={form.port}
            onChange={(event) => setForm({ ...form, port: event.target.value })}
            placeholder="22"
            type="number"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="ssh-username">Username</Label>
          <Input
            id="ssh-username"
            value={form.username}
            onChange={(event) =>
              setForm({ ...form, username: event.target.value })
            }
            placeholder="Username"
          />
        </div>
        <div className="space-y-2 md:col-span-2">
          <Label htmlFor="ssh-directory">Working directory</Label>
          <Input
            id="ssh-directory"
            value={form.workingDirectory}
            onChange={(event) =>
              setForm({ ...form, workingDirectory: event.target.value })
            }
            placeholder="/home/user/tutly-workspaces"
            className="font-mono"
          />
        </div>
        <div className="space-y-2 md:col-span-2">
          <Label htmlFor="ssh-private-key">Private key</Label>
          <Textarea
            id="ssh-private-key"
            value={form.privateKey}
            onChange={(event) =>
              setForm({ ...form, privateKey: event.target.value })
            }
            placeholder="Paste the private key"
            className="min-h-28 font-mono"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="ssh-passphrase">Passphrase</Label>
          <Input
            id="ssh-passphrase"
            value={form.passphrase}
            onChange={(event) =>
              setForm({ ...form, passphrase: event.target.value })
            }
            placeholder="Optional"
            type="password"
          />
        </div>
        <Button
          onClick={save}
          disabled={createConnection.isPending}
          className="self-end md:justify-self-end"
        >
          {createConnection.isPending && <Loader2 className="animate-spin" />}
          Save SSH provider
        </Button>
      </div>

      <div className="mt-5 space-y-2 empty:hidden">
        {connections.data?.map((connection) => (
          <div
            key={connection.id}
            className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <div className="text-foreground flex items-center gap-2 text-sm font-medium">
                <span className="truncate">{connection.name}</span>
                {connection.status === "ACTIVE" && (
                  <Badge variant="success">
                    <CheckCircle2 />
                    Active
                  </Badge>
                )}
              </div>
              <div className="text-muted-foreground text-xs break-words">
                {connection.provider} ·{" "}
                {String((connection.config as any)?.host ?? "local")}
                {connection.lastError ? ` · ${connection.lastError}` : ""}
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => testConnection.mutate({ id: connection.id })}
              >
                Test
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-destructive size-8"
                aria-label={`Delete ${connection.name}`}
                onClick={() => deleteConnection.mutate({ id: connection.id })}
              >
                <Trash2 />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
