export type Tone = "neutral" | "info" | "success" | "warning" | "danger";

export const toneSoft: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground",
  info: "bg-primary-soft text-primary",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-destructive-soft text-destructive",
};

export const toneFill: Record<Tone, string> = {
  neutral: "bg-chart-rest",
  info: "bg-chart-1",
  success: "bg-chart-3",
  warning: "bg-lamp",
  danger: "bg-destructive",
};

export const toneText: Record<Tone, string> = {
  neutral: "text-muted-foreground",
  info: "text-primary",
  success: "text-success",
  warning: "text-warning",
  danger: "text-destructive",
};
