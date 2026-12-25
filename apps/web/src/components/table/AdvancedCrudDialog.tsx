"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";
import { Textarea } from "@tutly/ui/textarea";

import type { Column } from "./types";

type Form = Record<string, any>;

function problemWith(column: Column, value: any): string | undefined {
  const { validation } = column;
  if (!validation) return undefined;
  const text = value === null || value === undefined ? "" : String(value);
  if (validation.required && !text.trim()) return `${column.name} is required`;
  if (text && validation.regex) {
    const candidate =
      column.type === "datetime-local" && text.includes("/")
        ? new Date(text).toISOString().slice(0, 16)
        : text;
    if (!validation.regex.test(candidate))
      return validation.message ?? "This doesn't look right";
  }
  return validation.custom?.(value);
}

export function AdvancedCrudDialog({
  open,
  onClose,
  onSubmit,
  title,
  description,
  columns,
  initialData,
  mode,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: Form) => Promise<void>;
  title: string;
  description?: string;
  columns: Column[];
  initialData?: Form;
  mode: "create" | "edit";
}) {
  const [form, setForm] = useState<Form>(initialData ?? {});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const fields = columns.filter(
    (column) => mode === "create" || !column.hidden,
  );

  const set = (column: Column, value: any) => {
    setForm((current) => ({ ...current, [column.key]: value }));
    setErrors(({ [column.key]: previous, ...rest }) => {
      const problem = previous && problemWith(column, value);
      return problem ? { ...rest, [column.key]: problem } : rest;
    });
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found = Object.fromEntries(
      fields.flatMap((column) => {
        const problem = problemWith(column, form[column.key]);
        return problem ? [[column.key, problem]] : [];
      }),
    );
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`field-${first}`)?.focus();
      return;
    }
    setSaving(true);
    try {
      await onSubmit(form);
    } finally {
      setSaving(false);
    }
  };

  const renderField = (column: Column) => {
    const id = `field-${column.key}`;
    const shared = {
      id,
      "aria-invalid": !!errors[column.key],
      "aria-describedby": errors[column.key] ? `${id}-error` : undefined,
    };
    if (column.type === "select") {
      return (
        <Select
          value={form[column.key] ? String(form[column.key]) : ""}
          onValueChange={(value) => set(column, value)}
        >
          <SelectTrigger {...shared}>
            <SelectValue placeholder="Choose one" />
          </SelectTrigger>
          <SelectContent>
            {column.options?.map((option) => (
              <SelectItem key={option.value} value={String(option.value)}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    }
    if (column.type === "textarea") {
      return (
        <Textarea
          {...shared}
          rows={column.rows}
          value={form[column.key] ?? ""}
          onChange={(event) => set(column, event.target.value)}
        />
      );
    }
    return (
      <Input
        {...shared}
        type={column.type}
        autoComplete="off"
        placeholder={column.placeholder}
        min={column.min}
        max={column.max}
        step={column.step}
        accept={column.type === "file" ? column.accept : undefined}
        multiple={column.type === "file" ? column.multiple : undefined}
        value={form[column.key] ?? ""}
        onChange={(event) => set(column, event.target.value)}
      />
    );
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className={description ? undefined : "sr-only"}>
            {description ?? "Fields marked required must be filled in."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          {fields.map((column) => (
            <div key={column.key} className="space-y-1.5">
              <Label htmlFor={`field-${column.key}`}>
                {column.label ?? column.name}
                {column.validation?.required && (
                  <span className="text-muted-foreground font-normal">
                    Required
                  </span>
                )}
              </Label>
              {renderField(column)}
              {errors[column.key] && (
                <p
                  id={`field-${column.key}-error`}
                  className="text-destructive text-[13px]"
                >
                  {errors[column.key]}
                </p>
              )}
            </div>
          ))}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              {mode === "create" ? title : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
