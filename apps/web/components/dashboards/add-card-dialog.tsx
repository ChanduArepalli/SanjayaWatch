"use client";

import Link from "next/link";
import { useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import type { CardCreate, Question } from "@/lib/api/types";
import { t } from "@/lib/i18n/en";
import { routes } from "@/lib/routes";

/** Add a saved query or a text note to the current page. */
export function AddCardDialog({
  open,
  onClose,
  questions,
  workspaceId,
  environmentId,
  onAdd,
  busy,
}: {
  open: boolean;
  onClose: () => void;
  questions: Question[];
  workspaceId: string;
  environmentId: string;
  onAdd: (
    card: Omit<CardCreate, "layout">,
    chartType: Question["visualisation"]["type"] | "text" | "heading",
  ) => void;
  busy: boolean;
}): ReactNode {
  const [kind, setKind] = useState<"question" | "text" | "heading">("question");
  const [questionId, setQuestionId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  // Clear the fields each time the dialog opens, so text from a previous card never lingers.
  const [wasOpen, setWasOpen] = useState(false);
  if (open && !wasOpen) {
    setWasOpen(true);
    setKind("question");
    setQuestionId("");
    setTitle("");
    setBody("");
  }
  if (!open && wasOpen) setWasOpen(false);
  const selected = questionId !== "" ? questionId : (questions[0]?.id ?? "");
  const question = questions.find((q) => q.id === selected);
  const labels = { question: "Saved query", text: "Text note", heading: "Heading" } as const;

  return (
    <Dialog open={open} onClose={onClose} title="Add a card">
      <div role="radiogroup" className="flex gap-1 rounded-[var(--radius-control)] bg-muted p-1 text-sm">
        {(["question", "text", "heading"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={kind === value}
            onClick={() => setKind(value)}
            className={`flex-1 rounded px-3 py-1.5 ${kind === value ? "bg-card shadow-sm" : "text-muted-foreground"}`}
          >
            {labels[value]}
          </button>
        ))}
      </div>
      {kind === "question" ? (
        questions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No saved queries yet.{" "}
            <Link href={routes.newQuestion(workspaceId, environmentId)} className="text-primary hover:underline">
              Write one
            </Link>
            .
          </p>
        ) : (
          <>
            <Field label="Query">
              <Select value={selected} onChange={(e) => setQuestionId(e.target.value)}>
                {questions.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.name} · {q.visualisation.type}
                    {q.refresh_seconds !== null ? ` · ${t.refresh.every(q.refresh_seconds)}` : ""}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Card title" hint="Leave empty to use the query's name.">
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </Field>
          </>
        )
      ) : kind === "heading" ? (
        <>
          <Field label="Heading">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Section title" />
          </Field>
          <Field label="Subtitle" hint="Optional line shown under the heading.">
            <Input value={body} onChange={(e) => setBody(e.target.value)} placeholder="Optional subtitle" />
          </Field>
        </>
      ) : (
        <>
          <Field label="Title">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Note" />
          </Field>
          <Field label="Text" hint="Markdown supported: # heading, **bold**, *italic*, `code`, - lists, [links](https://…).">
            <Textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} />
          </Field>
        </>
      )}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>{t.common.cancel}</Button>
        <Button
          variant="primary"
          disabled={
            busy ||
            (kind === "question"
              ? question === undefined
              : kind === "heading"
                ? title.trim() === ""
                : body.trim() === "")
          }
          onClick={() => {
            const named = title.trim() === "" ? {} : { title: title.trim() };
            if (kind === "question" && question !== undefined) {
              onAdd({ question_id: question.id, ...named }, question.visualisation.type);
            } else if (kind === "heading") {
              const sub = body.trim() === "" ? {} : { body: body.trim() };
              onAdd({ kind: "heading", title: title.trim(), ...sub }, "heading");
            } else {
              onAdd({ kind: "text", body: body.trim(), ...named }, "text");
            }
          }}
        >
          {t.common.add}
        </Button>
      </div>
    </Dialog>
  );
}
