"use client";

import type { ReactNode } from "react";

import { LineLoader } from "@/components/feedback/line-loader";
import { Problem } from "@/components/feedback/problem";
import { useQuestion } from "@/lib/queries/questions";

import { QueryEditor } from "./query-editor";

export function QuestionPage({
  workspaceId,
  environmentId,
  questionId,
}: {
  workspaceId: string;
  environmentId: string;
  questionId: string;
}): ReactNode {
  const question = useQuestion(workspaceId, questionId);
  if (question.isPending) return <LineLoader label="Loading query…" />;
  if (question.isError) return <Problem error={question.error} />;
  return (
    <QueryEditor
      key={question.data.id}
      workspaceId={workspaceId}
      environmentId={environmentId}
      question={question.data}
    />
  );
}
