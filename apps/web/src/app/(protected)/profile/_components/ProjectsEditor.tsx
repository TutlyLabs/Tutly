"use client";

import { useState } from "react";
import { Plus, Trash2, Link2 } from "lucide-react";
import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";
import { Textarea } from "@tutly/ui/textarea";

export type ProjectItem = {
  title: string;
  description: string;
  url: string;
  techStack: string[];
};

interface ProjectsEditorProps {
  initial?: ProjectItem[];
  onSave: (projects: ProjectItem[]) => Promise<void> | void;
  isSaving?: boolean;
  hideHeader?: boolean;
}

export function ProjectsEditor({
  initial = [],
  onSave,
  isSaving = false,
  hideHeader = false,
}: ProjectsEditorProps) {
  const [projects, setProjects] = useState<ProjectItem[]>(
    initial.length > 0
      ? initial
      : [{ title: "", description: "", url: "", techStack: [] }],
  );

  return (
    <div className="space-y-4">
      {!hideHeader && (
        <div>
          <h2 className="text-foreground text-base font-semibold">
            Portfolio projects
          </h2>
          <p className="text-muted-foreground mt-0.5 text-sm">
            Showcase your work. Projects appear on your public profile.
          </p>
        </div>
      )}

      {projects.map((proj, i) => (
        <div key={i} className="space-y-3 rounded-lg border p-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-foreground text-sm font-medium">
              Project {i + 1}
            </h4>
            <Button
              variant="ghost"
              size="icon"
              className="text-muted-foreground hover:bg-destructive/12 hover:text-destructive size-8"
              aria-label={`Remove project ${i + 1}`}
              onClick={() =>
                setProjects((prev) => prev.filter((_, j) => j !== i))
              }
            >
              <Trash2 />
            </Button>
          </div>
          <Input
            placeholder="Project title *"
            value={proj.title}
            onChange={(e) =>
              setProjects((prev) =>
                prev.map((p, j) =>
                  j === i ? { ...p, title: e.target.value } : p,
                ),
              )
            }
          />
          <Textarea
            placeholder="Brief description"
            rows={2}
            className="resize-none"
            value={proj.description}
            onChange={(e) =>
              setProjects((prev) =>
                prev.map((p, j) =>
                  j === i ? { ...p, description: e.target.value } : p,
                ),
              )
            }
          />
          <div className="relative">
            <Link2 className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
              placeholder="Project URL (optional)"
              className="pl-9"
              value={proj.url}
              onChange={(e) =>
                setProjects((prev) =>
                  prev.map((p, j) =>
                    j === i ? { ...p, url: e.target.value } : p,
                  ),
                )
              }
            />
          </div>
          <Input
            placeholder="Tech stack (comma separated, e.g. React, Node.js)"
            value={proj.techStack.join(", ")}
            onChange={(e) =>
              setProjects((prev) =>
                prev.map((p, j) =>
                  j === i
                    ? {
                        ...p,
                        techStack: e.target.value
                          .split(",")
                          .map((t) => t.trim())
                          .filter(Boolean),
                      }
                    : p,
                ),
              )
            }
          />
        </div>
      ))}

      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={projects.length >= 10}
          onClick={() =>
            setProjects((prev) => [
              ...prev,
              { title: "", description: "", url: "", techStack: [] },
            ])
          }
        >
          <Plus />
          Add project
        </Button>
        <Button
          onClick={() =>
            void onSave(projects.filter((p) => p.title.trim().length > 0))
          }
          disabled={isSaving}
        >
          {isSaving ? "Saving…" : "Save projects"}
        </Button>
      </div>
    </div>
  );
}
