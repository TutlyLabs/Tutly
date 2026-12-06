"use client";

import type { Template } from "../templetes";
import { templates } from "../templetes";
import { useRouter } from "next/navigation";

export default function SandboxTemplates() {
  const router = useRouter();

  const handleTemplateClick = (template: Template) => {
    router.push(
      `/playgrounds/sandbox?template=${template.template}&name=${encodeURIComponent(template.name)}`,
    );
  };

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {templates.map((template) => {
        const IconComponent = template.icon;

        return (
          <button
            type="button"
            key={template.template}
            className="bg-card text-card-foreground focus-visible:ring-ring hover:border-foreground/20 flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-left shadow-xs transition-[border-color,box-shadow] hover:shadow-sm focus-visible:ring-2 focus-visible:outline-none sm:p-5"
            onClick={() => handleTemplateClick(template)}
          >
            <div className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
              <IconComponent className="size-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-foreground text-sm font-semibold">
                {template.name}
              </h3>
              <p className="text-muted-foreground mt-0.5 line-clamp-1 text-sm">
                {template.description}
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
