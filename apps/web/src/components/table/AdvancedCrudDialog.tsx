"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@tutly/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@tutly/ui/dialog";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";

import { cn } from "@tutly/utils";

import type { Column } from "./DisplayTable";

const controlClassName =
  "border-input placeholder:text-muted-foreground dark:bg-input/30 focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 w-full min-w-0 rounded-md border bg-transparent px-3 text-base shadow-xs transition-[color,box-shadow] outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 md:text-sm";

interface AdvancedCrudDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: Record<string, any>) => Promise<void>;
  onDelete: () => Promise<void>;
  title: string;
  columns: Column[];
  initialData: Record<string, any> | undefined;
  mode: "create" | "edit" | "delete";
}

export function AdvancedCrudDialog({
  isOpen,
  onClose,
  onSubmit,
  onDelete,
  title,
  columns,
  initialData,
  mode,
}: AdvancedCrudDialogProps) {
  const [formData, setFormData] = useState<Record<string, any>>(
    initialData || {},
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setFormData(initialData || {});
    setErrors({});
  }, [initialData, isOpen]);

  const validateField = (column: Column, value: any): string | undefined => {
    const validation = column.validation;

    if (validation) {
      if (validation.required && (!value || value.toString().trim() === "")) {
        return `${column.name} is required`;
      }

      if (value && validation.regex) {
        if (column.type === "datetime-local") {
          let dateValue = value;
          if (typeof value === "string" && value.includes("/")) {
            const date = new Date(value);
            dateValue = date.toISOString().slice(0, 16);
          }

          if (!validation.regex.test(dateValue)) {
            return validation.message || "Invalid datetime format";
          }
        } else if (!validation.regex.test(value.toString())) {
          return validation.message || "Invalid format";
        }
      }

      if (validation.custom) {
        return validation.custom(value);
      }
    }

    return undefined;
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};
    let isValid = true;

    columns.forEach((column) => {
      if (mode === "edit" && column.hidden) {
        return;
      }
      const error = validateField(column, formData[column.key]);
      if (error) {
        newErrors[column.key] = error;
        isValid = false;
      }
    });

    setErrors(newErrors);
    return isValid;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "delete") {
      try {
        await onDelete();
        onClose();
      } catch (error) {
        toast.error("Failed to delete record");
      }
      return;
    }
    if (!validateForm()) {
      toast.error("Please fill in all required fields");
      return;
    }

    try {
      await onSubmit(formData);
      onClose();
    } catch (error) {
      toast.error(`Failed to ${mode} record`);
    }
  };

  const renderField = (column: Column) => {
    const commonProps = {
      id: column.key,
      name: column.key,
      value: formData[column.key] || "",
      onChange: (
        e: React.ChangeEvent<
          HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
        >,
      ) => {
        setFormData({ ...formData, [column.key]: e.target.value });
        const error = validateField(column, e.target.value);
        setErrors((prev) => ({ ...prev, [column.key]: error || "" }));
      },
      "aria-invalid": errors[column.key] ? true : undefined,
      className: controlClassName,
      min: column.min,
      max: column.max,
      step: column.step,
    };

    switch (column.type) {
      case "select":
        return (
          <select
            {...commonProps}
            className={cn(commonProps.className, "h-9 py-1")}
          >
            <option value="">Select {column.name}</option>
            {column.options?.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        );

      case "textarea":
        return (
          <textarea
            {...commonProps}
            className={cn(commonProps.className, "min-h-20 py-2")}
            rows={column.rows}
          />
        );

      default:
        return (
          <Input
            type={column.type}
            {...commonProps}
            className={undefined}
            accept={column.type === "file" ? column.accept : undefined}
            multiple={column.type === "file" ? column.multiple : undefined}
          />
        );
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {(mode === "edit" || mode === "create") &&
            columns
              .filter((column) => mode === "create" || !column.hidden)
              .map((column) => (
                <div key={column.key} className="space-y-2">
                  <Label htmlFor={column.key}>
                    {column.label || column.name}
                    {column.validation?.required && (
                      <span className="text-destructive ml-1">*</span>
                    )}
                  </Label>
                  {renderField(column)}
                  {errors[column.key] && (
                    <p className="text-destructive text-xs">
                      {errors[column.key]}
                    </p>
                  )}
                </div>
              ))}
          {mode === "delete" && (
            <p className="text-muted-foreground text-sm">
              Are you sure you want to delete this record? This action cannot be
              undone.
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={mode === "delete" ? "destructive" : "default"}
            >
              {mode === "create"
                ? "Create"
                : mode === "edit"
                  ? "Save"
                  : "Confirm delete"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
