"use client";

import { useSearchParams } from "next/navigation";

import { NoticePage } from "@/components/college-notices/NoticeForm";

export default function Notice() {
  const id = useSearchParams().get("id");
  return <NoticePage key={id} noticeId={id} />;
}
