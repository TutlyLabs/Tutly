"use client";

import {
  type ComponentProps,
  type ReactNode,
  useEffect,
  useId,
  useState,
} from "react";
import { Check, Eye, EyeOff } from "lucide-react";

import { Button } from "@tutly/ui/button";
import { Input } from "@tutly/ui/input";
import { Label } from "@tutly/ui/label";
import { cn } from "@tutly/utils";

export const SHORTEST_PASSWORD = 8;
export const LONGEST_PASSWORD = 128;

type FieldProps = Omit<ComponentProps<"input">, "id" | "type"> & {
  label: string;
  /** At the end of the line of the label. */
  aside?: ReactNode;
  note?: ReactNode;
  /** What is wrong. It takes the place of the note. */
  problem?: string;
};

/** A field with its name above it, and what is wrong below it. */
export function TextField({
  type = "text",
  ...props
}: FieldProps & {
  type?: "text" | "email";
}) {
  return <Field {...props} type={type} />;
}

/** The browser's own way of sending would put a GET form into the address. */
export function SignInForm({
  button,
  size = "lg",
  isBusy,
  onSubmit,
  children,
}: {
  button: string;
  size?: "default" | "lg";
  isBusy: boolean;
  onSubmit: (values: FormData) => Promise<void>;
  children: ReactNode;
}) {
  const [isReady, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <form
      method="post"
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isBusy) void onSubmit(new FormData(event.currentTarget));
      }}
    >
      {children}
      <Button
        type="submit"
        size={size}
        className={cn("w-full", !isBusy && "disabled:opacity-100")}
        disabled={!isReady || isBusy}
      >
        {button}
      </Button>
    </form>
  );
}

/** What somebody typed, without the spaces a phone adds. */
export const typed = (values: FormData, name: string) => {
  const value = values.get(name);
  return typeof value === "string" ? value.trim() : "";
};

/** What is wrong with a new password, if anything. */
export const passwordProblem = (password: string) => {
  if (password.length < SHORTEST_PASSWORD)
    return `Use at least ${SHORTEST_PASSWORD} letters or signs.`;
  if (password.length > LONGEST_PASSWORD)
    return `Use at most ${LONGEST_PASSWORD} letters or signs.`;
};

/** A field for a password that is being chosen. */
export function NewPasswordField(props: Omit<FieldProps, "note">) {
  const [length, setLength] = useState(0);
  return (
    <PasswordField
      {...props}
      autoComplete="new-password"
      onChange={(event) => setLength(event.target.value.length)}
      note={
        length >= SHORTEST_PASSWORD ? (
          <span className="text-foreground inline-flex items-center gap-1.25">
            <Check className="text-success size-3.75" />
            Long enough
          </span>
        ) : (
          `At least ${SHORTEST_PASSWORD} letters or signs`
        )
      }
    />
  );
}

/** One field is enough, because the eye shows what was typed. */
export function PasswordField(props: FieldProps) {
  const [isShown, setShown] = useState(false);
  const Icon = isShown ? EyeOff : Eye;
  return (
    <Field
      {...props}
      type={isShown ? "text" : "password"}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      className={cn("pr-12", props.className)}
    >
      <button
        type="button"
        onClick={() => setShown(!isShown)}
        aria-label={isShown ? "Hide the password" : "Show the password"}
        aria-pressed={isShown}
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute inset-y-0 right-0 grid w-12 cursor-pointer place-items-center rounded-(--field-radius) outline-none focus-visible:ring-2 focus-visible:ring-inset"
      >
        <Icon className="size-4.5" />
      </button>
    </Field>
  );
}

function Field({
  label,
  aside,
  note,
  problem,
  className,
  children,
  ...input
}: FieldProps & { type: string; children?: ReactNode }) {
  const id = useId();
  const below = problem ?? note;
  return (
    <div>
      <div className="mb-1.75 flex items-baseline justify-between gap-3">
        <Label htmlFor={id} className="text-[0.90625rem] font-semibold">
          {label}
        </Label>
        {aside}
      </div>
      <div className="relative">
        <Input
          {...input}
          id={id}
          className={cn("h-11.5 px-3.5", className)}
          aria-invalid={problem ? true : undefined}
          aria-describedby={below ? `${id}-below` : undefined}
        />
        {children}
      </div>
      {below && (
        <p
          id={`${id}-below`}
          role={problem ? "alert" : undefined}
          className={cn(
            "mt-1.75 text-[0.84375rem] leading-normal",
            problem ? "text-danger" : "text-muted-foreground",
          )}
        >
          {below}
        </p>
      )}
    </div>
  );
}
