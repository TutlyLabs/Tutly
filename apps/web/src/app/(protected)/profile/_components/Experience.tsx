"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { Profile } from "@tutly/db/browser";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import * as z from "zod";

import { Button } from "@tutly/ui/button";
import { Card, CardContent } from "@tutly/ui/card";
import { DatePicker } from "@tutly/ui/date-picker";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@tutly/ui/form";
import { Input } from "@tutly/ui/input";

import { SectionHeader } from "./SectionHeader";

const experienceSchema = z.object({
  company: z.string().min(1, "Company name is required"),
  role: z.string().min(1, "Role is required"),
  workLocation: z.string().optional(),
  workCity: z.string().optional(),
  startDate: z.date(),
  endDate: z.date().optional(),
});

const formSchema = z.object({
  experiences: z.array(experienceSchema),
});

interface ExperienceProps {
  experiences: Array<Record<string, any>>;
  onUpdate: (profile: Partial<Profile>) => Promise<void>;
  defaultEditing?: boolean;
}

export default function Experience({
  experiences,
  onUpdate,
  defaultEditing = false,
}: ExperienceProps) {
  const [isEditing, setIsEditing] = useState(defaultEditing);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      experiences: experiences || [
        {
          company: "",
          role: "",
          workLocation: "",
          workCity: "",
          startDate: new Date(),
        },
      ],
    },
  });

  async function onSubmit(values: z.infer<typeof formSchema>) {
    try {
      await onUpdate({
        experiences:
          values.experiences?.map((exp) => ({
            ...exp,
            startDate: exp.startDate.toISOString(),
            endDate: exp.endDate?.toISOString(),
          })) ?? [],
      });
      setIsEditing(false);
    } catch (error) {
      console.error(error);
    }
  }

  const addExperience = () => {
    const experiences = form.getValues("experiences");
    form.setValue("experiences", [
      ...experiences,
      {
        company: "",
        role: "",
        workLocation: "",
        workCity: "",
        startDate: new Date(),
      },
    ]);
  };

  const removeExperience = (index: number) => {
    const experiences = form.getValues("experiences");
    form.setValue(
      "experiences",
      experiences.filter((_, i) => i !== index),
    );
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Experience"
        description="Companies you've worked at."
        isEditing={isEditing}
        onToggle={() => setIsEditing(!isEditing)}
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <div className="space-y-4">
            {form.watch("experiences").map((_, index) => (
              <Card key={index} className="shadow-none">
                <CardContent className="p-4">
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <FormField
                      control={form.control}
                      name={`experiences.${index}.company`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Company</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="Enter company name"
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
                      name={`experiences.${index}.role`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Role</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="Enter role"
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
                      name={`experiences.${index}.workLocation`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Work location</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="Enter work location"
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
                      name={`experiences.${index}.workCity`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>City</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="Enter city"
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
                      name={`experiences.${index}.startDate`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Start date</FormLabel>
                          <FormControl>
                            <DatePicker
                              date={field.value}
                              onChange={field.onChange}
                              disabled={!isEditing}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name={`experiences.${index}.endDate`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>End date</FormLabel>
                          <FormControl>
                            <DatePicker
                              date={field.value}
                              onChange={field.onChange}
                              disabled={!isEditing}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  {isEditing && index > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive mt-4"
                      onClick={() => removeExperience(index)}
                    >
                      <Trash2 />
                      Remove experience
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          {isEditing && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button type="button" variant="outline" onClick={addExperience}>
                <Plus />
                Add experience
              </Button>
              <Button type="submit">Save changes</Button>
            </div>
          )}
        </form>
      </Form>
    </div>
  );
}
