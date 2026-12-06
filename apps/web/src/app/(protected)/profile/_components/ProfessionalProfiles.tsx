"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { Profile } from "@tutly/db/browser";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  RiCodeBoxLine,
  RiCodeLine,
  RiCodeSSlashLine,
  RiGithubLine,
  RiTerminalBoxLine,
} from "react-icons/ri";
import * as z from "zod";

import { Button } from "@tutly/ui/button";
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

import { SectionHeader } from "./SectionHeader";

const formSchema = z.object({
  github: z
    .string()
    .refine(
      (val) =>
        !val.includes("/") && !/(^|[/.@])github\.com(?:[/.]|$)/i.test(val),
      "Please enter only username",
    )
    .optional()
    .or(z.literal("")),
  interviewbit: z
    .string()
    .refine(
      (val) =>
        !val.includes("/") &&
        !/(^|[/.@])interviewbit\.com(?:[/.]|$)/i.test(val),
      "Please enter only username",
    )
    .optional()
    .or(z.literal("")),
  leetcode: z
    .string()
    .refine(
      (val) =>
        !val.includes("/") && !/(^|[/.@])leetcode\.com(?:[/.]|$)/i.test(val),
      "Please enter only username",
    )
    .optional()
    .or(z.literal("")),
  codechef: z
    .string()
    .refine(
      (val) =>
        !val.includes("/") && !/(^|[/.@])codechef\.com(?:[/.]|$)/i.test(val),
      "Please enter only username",
    )
    .optional()
    .or(z.literal("")),
  codeforces: z
    .string()
    .refine(
      (val) =>
        !val.includes("/") && !/(^|[/.@])codeforces\.com(?:[/.]|$)/i.test(val),
      "Please enter only username",
    )
    .optional()
    .or(z.literal("")),
  hackerrank: z
    .string()
    .refine(
      (val) =>
        !val.includes("/") && !/(^|[/.@])hackerrank\.com(?:[/.]|$)/i.test(val),
      "Please enter only username",
    )
    .optional()
    .or(z.literal("")),
});

interface ProfessionalProfilesProps {
  professionalProfiles: Record<string, string>;
  onUpdate: (profile: {
    professionalProfiles: Record<string, string>;
  }) => Promise<void>;
  defaultEditing?: boolean;
}

export default function ProfessionalProfiles({
  professionalProfiles,
  onUpdate,
  defaultEditing = false,
}: ProfessionalProfilesProps) {
  const [isEditing, setIsEditing] = useState(defaultEditing);

  const { mutate: validateHandles } =
    api.codingPlatforms.validatePlatformHandles.useMutation({
      onSuccess: async (data) => {
        if (!data.valid) {
          toast.error(`Invalid handles: ${data.invalidFields.join(", ")}`);
          return;
        }
        toast.dismiss();
        try {
          await onUpdate({ professionalProfiles: form.getValues() });
        } catch {
          toast.error("Failed to save professional profiles");
          return;
        }
        setIsEditing(false);
      },
      onError: (error) => {
        toast.error(error.message || "Something went wrong");
      },
    });

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      github: professionalProfiles?.github ?? "",
      interviewbit: professionalProfiles?.interviewbit ?? "",
      leetcode: professionalProfiles?.leetcode ?? "",
      codechef: professionalProfiles?.codechef ?? "",
      codeforces: professionalProfiles?.codeforces ?? "",
      hackerrank: professionalProfiles?.hackerrank ?? "",
    },
  });

  async function onSubmit(values: z.infer<typeof formSchema>) {
    try {
      const validationValues = Object.fromEntries(
        Object.entries(values).filter(
          ([_, value]) => value !== "" && value !== undefined,
        ),
      );
      toast.loading("Validating handles...");
      validateHandles({
        handles: validationValues as Record<string, string>,
      });
    } catch (error) {
      toast.error("Something went wrong");
    }
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Professional profiles"
        description="Your handles on coding platforms."
        isEditing={isEditing}
        onToggle={() => setIsEditing(!isEditing)}
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FormField
              control={form.control}
              name="leetcode"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2">
                    <RiCodeBoxLine className="text-muted-foreground size-4" />
                    LeetCode username
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder="username"
                      {...field}
                      disabled={!isEditing}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="codechef"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2">
                    <RiCodeSSlashLine className="text-muted-foreground size-4" />
                    CodeChef username
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder="username"
                      {...field}
                      disabled={!isEditing}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="codeforces"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2">
                    <RiTerminalBoxLine className="text-muted-foreground size-4" />
                    Codeforces username
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder="username"
                      {...field}
                      disabled={!isEditing}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="hackerrank"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2">
                    <RiCodeLine className="text-muted-foreground size-4" />
                    HackerRank username
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder="username"
                      {...field}
                      disabled={!isEditing}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="interviewbit"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2">
                    <RiCodeLine className="text-muted-foreground size-4" />
                    InterviewBit username
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder="username"
                      {...field}
                      disabled={!isEditing}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="github"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="flex items-center gap-2">
                    <RiGithubLine className="text-muted-foreground size-4" />
                    GitHub username
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder="username"
                      {...field}
                      disabled={!isEditing}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          {isEditing && (
            <Button type="submit" className="w-full sm:w-auto">
              Save changes
            </Button>
          )}
        </form>
      </Form>
    </div>
  );
}
