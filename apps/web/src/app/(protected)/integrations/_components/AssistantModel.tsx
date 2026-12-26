"use client";

import { useId, useState } from "react";

import { assistantModel, modelToUse } from "@/lib/assistant-model";
import { api } from "@/trpc/react";
import { Label } from "@tutly/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { toast } from "@tutly/ui/toast";

/** Which model of this key answers in the assistant. */
export function AssistantModel() {
  const id = useId();
  const { data } = api.aiQuery.getAvailableModels.useQuery();
  const [chosen, setChosen] = useState(assistantModel.get);
  const models = data?.models ?? [];
  const model = modelToUse(models, chosen);
  if (!model || models.length < 2) return null;
  return (
    <div className="mt-5 max-w-sm space-y-1.5">
      <Label htmlFor={id}>Model for the assistant</Label>
      <Select
        value={model.name}
        onValueChange={(name) => {
          assistantModel.set(name);
          setChosen(name);
          toast.saved("model");
        }}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {models.map(({ name, displayName }) => (
            <SelectItem key={name} value={name}>
              {displayName}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
