"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { Account } from "@tutly/db/browser";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";
import Link from "next/link";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@tutly/ui/accordion";
import { Button } from "@tutly/ui/button";
import { Badge } from "@tutly/ui/badge";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@tutly/ui/form";
import { Input } from "@tutly/ui/input";
import { api } from "@/trpc/react";
import Image from "next/image";

export const GeminiIntegration = ({
  gemini,
}: {
  gemini?: Account | undefined;
}) => {
  const formSchema = z.object({
    apiKey: z.string().min(1, "API key is required"),
  });

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { apiKey: gemini?.accessToken || "" },
  });

  const [checking, setChecking] = useState(false);
  const [showChecks, setShowChecks] = useState(false);
  const [results, setResults] = useState<{
    validation: {
      ok: boolean | null;
      error?: string;
      modelsCount?: number;
      models?: string[];
    } | null;
  }>({
    validation: null,
  });
  const [editMode, setEditMode] = useState(!gemini);
  const inputRef = useRef<HTMLInputElement>(null);

  // tRPC mutations
  const validateApiKeyMutation = api.gemini.validateApiKey.useMutation();
  const saveAccountMutation = api.gemini.saveGeminiAccount.useMutation();

  function handleEdit() {
    setEditMode(true);
    form.setValue("apiKey", "");
  }

  useEffect(() => {
    if (editMode && inputRef.current) {
      inputRef.current.focus();
    }
  }, [editMode]);

  async function onValidate(values: z.infer<typeof formSchema>) {
    setChecking(true);
    setShowChecks(true);
    setResults({ validation: null });

    try {
      // Validate API key
      setResults((prev) => ({ ...prev, validation: { ok: null } }));
      const validateResult = await validateApiKeyMutation.mutateAsync({
        apiKey: values.apiKey,
      });

      if (validateResult.ok) {
        setResults((prev) => ({
          ...prev,
          validation: {
            ok: true,
            modelsCount: validateResult.modelsCount,
            models: validateResult.models,
          },
        }));

        await new Promise((resolve) => setTimeout(resolve, 5000));

        // Save the account
        try {
          const saveResult = await saveAccountMutation.mutateAsync({
            apiKey: values.apiKey,
          });
          if (saveResult.ok) {
            toast.success(
              "Gemini API key is valid and has been saved successfully!",
            );
            setEditMode(false);
          } else {
            toast.error("API key validated but failed to save in database.");
          }
        } catch (e) {
          toast.error("API key validated but error saving in database.");
        }
      } else {
        setResults((prev) => ({
          ...prev,
          validation: {
            ok: false,
            error: validateResult.error || "Validation failed",
          },
        }));

        await new Promise((resolve) => setTimeout(resolve, 5000));

        toast.error(validateResult.error || "API key validation failed.");
      }
    } catch (err: any) {
      toast.error(
        err?.message || "An unexpected error occurred during validation.",
      );
      setResults((prev) => ({
        ...prev,
        validation: {
          ok: false,
          error: err?.message || "Unexpected error",
        },
      }));
    } finally {
      setChecking(false);
    }
  }

  return (
    <Accordion
      type="single"
      collapsible
      className="bg-card w-full rounded-xl border shadow-xs"
    >
      <AccordionItem value="gemini">
        <AccordionTrigger className="items-center px-4 py-3 hover:no-underline sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <Image
              src="/integrations/gemini.png"
              alt="Gemini"
              width={28}
              height={28}
              className="size-8 shrink-0 object-contain"
            />
            <span className="text-foreground truncate text-sm font-semibold">
              Gemini API
            </span>
            <Badge variant={gemini ? "success" : "muted"}>
              {gemini ? "Connected" : "Not connected"}
            </Badge>
          </div>
        </AccordionTrigger>
        <AccordionContent className="px-4 sm:px-5">
          <div className="flex flex-col">
            <div className="bg-muted/50 text-muted-foreground mb-4 rounded-lg border p-4 text-sm">
              <p className="text-foreground mb-2 font-medium">
                How to set up the Gemini API integration
              </p>
              <ol className="list-inside list-decimal space-y-1">
                <li>
                  Go to{" "}
                  <Link
                    href="https://aistudio.google.com/app/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    Google AI Studio
                  </Link>{" "}
                  and create an API key.
                </li>
                <li>Copy the API key and paste it below.</li>
                <li>Select Validate to check the key.</li>
              </ol>
            </div>
          </div>
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(onValidate)}
              className="flex flex-col gap-2"
              autoComplete="off"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <FormField
                  control={form.control}
                  name="apiKey"
                  render={({ field }) => (
                    <FormItem className="w-full space-y-2">
                      <FormLabel>Gemini API key</FormLabel>
                      <FormControl>
                        <Input
                          id="gemini-api-key"
                          type="text"
                          placeholder="API Key"
                          className="w-full"
                          {...field}
                          disabled={!editMode || checking}
                          ref={inputRef}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {(!gemini || editMode) && (
                  <Button
                    type="submit"
                    className="shrink-0"
                    disabled={checking || !editMode}
                  >
                    {checking && <Loader2 className="animate-spin" />}
                    Validate
                  </Button>
                )}

                {gemini && !editMode && (
                  <Button
                    type="button"
                    variant="outline"
                    className="shrink-0"
                    onClick={handleEdit}
                  >
                    Edit
                  </Button>
                )}
              </div>
            </form>
          </Form>
          {showChecks && editMode && (
            <div className="mt-4">
              <div className="flex w-full flex-col gap-3 rounded-lg border p-4">
                <h4 className="text-foreground text-sm font-semibold">
                  API validation
                </h4>
                <ValidationCheck
                  label="API key validation"
                  result={results.validation}
                />
              </div>
            </div>
          )}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
};

function ValidationCheck({
  label,
  result,
}: {
  label: string;
  result: {
    ok: boolean | null;
    error?: string;
    modelsCount?: number;
    models?: string[];
  } | null;
}) {
  let icon = <Loader2 className="text-muted-foreground size-4 animate-spin" />;
  let errorMsg = "";
  let successContent = null;

  if (result && result.ok === true) {
    icon = <CheckCircle2 className="text-success size-4" />;
    if (result.models && result.models.length > 0) {
      successContent = (
        <div className="text-xs">
          <div className="text-muted-foreground mb-2 font-medium tabular-nums">
            Available models ({result.modelsCount})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {result.models.map((model, index) => (
              <Badge key={index} variant="success" className="font-mono">
                {model}
              </Badge>
            ))}
          </div>
        </div>
      );
    }
  } else if (result && result.ok === false) {
    icon = <XCircle className="text-destructive size-4" />;
    errorMsg = result.error || "";
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="shrink-0">{icon}</span>
        <span className="text-foreground font-medium">{label}</span>
        {errorMsg && (
          <span className="text-destructive text-xs">{errorMsg}</span>
        )}
      </div>
      {successContent}
    </div>
  );
}
