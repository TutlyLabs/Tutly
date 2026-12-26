"use client";

import { use } from "react";
import dynamic from "next/dynamic";

import { useLook } from "@/lib/use-look";

const Question = dynamic(() => import("./Question").then((m) => m.Question));
const TodayQuestion = dynamic(() =>
  import("./TodayQuestion").then((m) => m.TodayQuestion),
);

export default function QuestionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const isNew = useLook() === "new";
  return isNew ? <Question id={id} /> : <TodayQuestion id={id} />;
}
