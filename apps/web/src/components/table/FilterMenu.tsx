"use client";

import { ListFilter, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@tutly/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@tutly/ui/select";

import type { Column, FilterCondition, FilterOperator } from "./types";

const TEXT_OPERATORS: [FilterOperator, string][] = [
  ["contains", "contains"],
  ["equals", "is exactly"],
  ["startsWith", "starts with"],
  ["endsWith", "ends with"],
];
const NUMBER_OPERATORS: [FilterOperator, string][] = [
  ["equals", "is"],
  ["greaterThan", "is more than"],
  ["lessThan", "is less than"],
];

const operatorsFor = (column?: Column) =>
  column?.type === "select"
    ? TEXT_OPERATORS.slice(1, 2)
    : column?.type === "number"
      ? NUMBER_OPERATORS
      : TEXT_OPERATORS;

const columnLabel = (column: Column) => column.label ?? column.name;

export function FilterMenu({
  columns,
  onAdd,
}: {
  columns: Column[];
  onAdd: (filter: FilterCondition) => void;
}) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(columns[0]?.key ?? "");
  const [operator, setOperator] = useState<FilterOperator>("contains");
  const [value, setValue] = useState("");
  const column = columns.find((item) => item.key === key);
  const operators = operatorsFor(column);
  const chosen = operators.some(([id]) => id === operator)
    ? operator
    : operators[0]![0];

  if (columns.length === 0) return null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" aria-label="Add a filter">
          <ListFilter />
          <span className="max-sm:hidden">Filter</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 rounded-xl">
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!value.trim()) return;
            onAdd({ column: key, operator: chosen, value: value.trim() });
            setValue("");
            setOpen(false);
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            <Select
              value={key}
              onValueChange={(next) => {
                setKey(next);
                setValue("");
              }}
            >
              <SelectTrigger aria-label="Column">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {columns.map((item) => (
                  <SelectItem key={item.key} value={item.key}>
                    {columnLabel(item)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={chosen}
              onValueChange={(next) => setOperator(next as FilterOperator)}
            >
              <SelectTrigger aria-label="Condition">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {operators.map(([id, label]) => (
                  <SelectItem key={id} value={id}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="filter-value" className="sr-only">
              Value
            </Label>
            {column?.type === "select" ? (
              <Select value={value} onValueChange={setValue}>
                <SelectTrigger id="filter-value">
                  <SelectValue placeholder="Choose a value" />
                </SelectTrigger>
                <SelectContent>
                  {column.options?.map((option) => (
                    <SelectItem key={option.value} value={String(option.value)}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input
                id="filter-value"
                placeholder="Value"
                value={value}
                onChange={(event) => setValue(event.target.value)}
              />
            )}
          </div>
          <Button type="submit" className="w-full" disabled={!value.trim()}>
            Apply filter
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

export function FilterChips({
  columns,
  filters,
  onRemove,
  onClear,
}: {
  columns: Column[];
  filters: FilterCondition[];
  onRemove: (index: number) => void;
  onClear: () => void;
}) {
  if (filters.length === 0) return null;
  return (
    <ul className="flex flex-wrap items-center gap-2" aria-label="Filters">
      {filters.map((filter, index) => {
        const column = columns.find((item) => item.key === filter.column);
        const label = column ? columnLabel(column) : filter.column;
        const verb = operatorsFor(column).find(
          ([id]) => id === filter.operator,
        );
        const shown =
          column?.options?.find((item) => String(item.value) === filter.value)
            ?.label ?? filter.value;
        return (
          <li
            key={`${filter.column}-${index}`}
            className="bg-primary-soft flex h-7 items-center gap-1 rounded-full pr-1 pl-3 text-[13px]"
          >
            <span className="text-muted-foreground">
              {label} {verb?.[1] ?? filter.operator}
            </span>
            <span className="font-medium">{shown}</span>
            <button
              type="button"
              aria-label={`Remove filter: ${label}`}
              onClick={() => onRemove(index)}
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring grid size-5 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2"
            >
              <X className="size-3.5" />
            </button>
          </li>
        );
      })}
      <li>
        <Button variant="ghost" size="sm" onClick={onClear}>
          Clear all
        </Button>
      </li>
    </ul>
  );
}
