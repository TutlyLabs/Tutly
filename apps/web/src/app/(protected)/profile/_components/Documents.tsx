"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { Profile } from "@tutly/db/browser";
import { FileType } from "@tutly/db/browser";
import { Loader2, Upload } from "lucide-react";
import { type ChangeEvent, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";
import Link from "next/link";
import { useRouter } from "next/navigation";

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
import { useFileUpload } from "@/components/useFileUpload";
import { api } from "@/trpc/react";

import { SectionHeader } from "./SectionHeader";

const formSchema = z.object({
  resume: z.string().optional(),
});

interface DocumentsProps {
  documents: Record<string, string>;
  onUpdate: (profile: Partial<Profile>) => Promise<void>;
}

export default function Documents({ documents, onUpdate }: DocumentsProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const router = useRouter();

  const { uploadFile } = useFileUpload({
    fileType: FileType.OTHER,
    onUpload: async (file) => {
      if (!file?.publicUrl) return;
      try {
        await onUpdate({
          documents: {
            resume: file.publicUrl,
          },
        });
        toast.success("Resume uploaded successfully");
        router.refresh();
      } catch (error) {
        toast.error("Failed to upload resume");
      }
    },
  });

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    setIsUploading(true);

    try {
      const file = e.target.files[0];
      if (!file) return;
      await uploadFile(file);
    } catch (error) {
      toast.error("Failed to upload resume");
    } finally {
      setIsUploading(false);
    }
  };

  const [isEditing, setIsEditing] = useState(false);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      resume: documents?.resume || "",
    },
  });

  async function onSubmit(values: z.infer<typeof formSchema>) {
    try {
      await onUpdate({
        documents: values,
      });
      setIsEditing(false);
    } catch (error) {
      console.error(error);
    }
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Documents"
        description="Resume and other supporting files."
        isEditing={isEditing}
        onToggle={() => setIsEditing(!isEditing)}
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <div className="grid grid-cols-1 gap-4">
            <FormField
              control={form.control}
              name="resume"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Resume</FormLabel>
                  <FormControl>
                    <div className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:gap-4">
                      <div className="relative min-w-0 flex-1">
                        <Input
                          type="file"
                          accept=".pdf,.doc,.docx"
                          ref={fileInputRef}
                          onChange={handleUpload}
                          disabled={!isEditing || isUploading}
                          className="file:bg-secondary file:text-secondary-foreground h-11 cursor-pointer p-1.5 file:mr-3 file:h-full file:cursor-pointer file:rounded-md file:px-3"
                        />
                        {isUploading && (
                          <div className="bg-background/70 absolute inset-0 flex items-center justify-center rounded-md">
                            <Loader2 className="text-muted-foreground size-4 animate-spin" />
                          </div>
                        )}
                      </div>
                      {field.value && (
                        <Link
                          href={field.value}
                          className="text-primary shrink-0 text-sm font-medium underline-offset-4 hover:underline"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          View current resume
                        </Link>
                      )}
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          {isEditing && (
            <Button type="submit" className="w-full sm:w-auto">
              <Upload />
              Save documents
            </Button>
          )}
        </form>
      </Form>
    </div>
  );
}
