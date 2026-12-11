"use client";

import { useParams } from "next/navigation";
import type { ReactNode } from "react";

import { QuestionPage } from "@/components/queries/question-page";
import { useRouteIds } from "@/lib/routes";

export default function Page(): ReactNode {
  const ids = useRouteIds();
  const { question } = useParams<{ question: string }>();
  return <QuestionPage {...ids} questionId={question} />;
}
