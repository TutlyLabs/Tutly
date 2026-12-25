import type { ReactNode } from "react";

export interface IAction {
  label: string;
  icon: ReactNode;
  onClick: (row: any) => void | Promise<void>;
  variant?: "default" | "destructive";
}

export type FilterOperator =
  | "contains"
  | "equals"
  | "startsWith"
  | "endsWith"
  | "greaterThan"
  | "lessThan";

export type FilterCondition = {
  column: string;
  value: string;
  operator: FilterOperator;
};

export type Column = {
  key: string;
  name: string;
  label?: string;
  type?:
    | "text"
    | "number"
    | "date"
    | "datetime-local"
    | "time"
    | "email"
    | "tel"
    | "url"
    | "password"
    | "select"
    | "textarea"
    | "checkbox"
    | "radio"
    | "color"
    | "file"
    | "range"
    | "month"
    | "week";
  options?: { label: string; value: any }[];
  sortable?: boolean;
  filterable?: boolean;
  hidden?: boolean;
  render?: (value: any, row: any) => ReactNode;
  skeleton?: ReactNode;
  className?: string;
  validation?: {
    required?: boolean;
    regex?: RegExp;
    pattern?: RegExp;
    message?: string;
    minLength?: number;
    maxLength?: number;
    custom?: (value: any) => string | undefined;
  };
  min?: number | string;
  max?: number | string;
  step?: number | string;
  rows?: number;
  accept?: string;
  multiple?: boolean;
  placeholder?: string;
  hideInTable?: boolean;
};
