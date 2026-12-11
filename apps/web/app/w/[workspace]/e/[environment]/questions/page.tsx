"use client";

import type { ReactNode } from "react";

import { QuestionList } from "@/components/queries/question-list";
import { useRouteIds } from "@/lib/routes";

export default function Page(): ReactNode {
  const ids = useRouteIds();
  return <QuestionList {...ids} />;
}
