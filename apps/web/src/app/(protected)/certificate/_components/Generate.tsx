"use client";

import { useState } from "react";

import { loadWithRetry } from "@/lib/load-with-retry";
import { saveDataUrl } from "@/lib/native-files";

import Certificate from "./Certificate";

type GenerateProps = {
  user: { username: string; name: string };
  courseTitle?: string;
  organizationName?: string | null;
};

export default function Generate({
  user,
  courseTitle,
  organizationName,
}: GenerateProps) {
  const [isLoading, setIsLoading] = useState(false);

  const downloadCertificate = async () => {
    const certificateElement = document.getElementById("certificate");
    if (!certificateElement) return;

    setIsLoading(true);
    try {
      const { default: html2canvas } = await loadWithRetry(
        () => import("html2canvas"),
      );
      const canvas = await html2canvas(certificateElement);
      const imgData = canvas.toDataURL("image/png");
      await saveDataUrl(imgData, `${user?.name}_Certificate.png`);
    } catch (error) {
      console.error("Failed to generate certificate:", error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div>
      {isLoading && (
        <div className="bg-opacity-50 fixed inset-0 z-50 flex items-center justify-center bg-black text-lg font-bold text-white">
          Download in progreess...
        </div>
      )}
      <button
        type="button"
        onClick={() => void downloadCertificate()}
        className="bg-primary text-primary-foreground hover:bg-primary/90 mb-4 inline-flex h-9 cursor-pointer items-center rounded-md px-4 text-sm font-medium shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        disabled={isLoading}
      >
        {isLoading ? "Downloading…" : "Download Certificate"}
      </button>
      <div className="mx-auto w-[800px]">
        <Certificate
          id="certificate"
          studentName={user.name}
          rollNumber={user.username}
          courseTitle={courseTitle}
          organizationName={organizationName}
        />
      </div>
    </div>
  );
}
