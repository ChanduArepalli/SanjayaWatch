"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { PlusIcon } from "@/components/ui/icons";
import type { Snippet } from "@/lib/api/types";
import { errorText } from "@/components/feedback/problem";
import { useDeleteSnippet, useSaveSnippet, useSnippets } from "@/lib/queries/snippets";

const NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const ARG_RE = /\{\{\s*arg:\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g;

/** The reference to drop into a query. If the snippet body declares `{{arg: key}}` placeholders,
 *  pre-fill the call with those keys so the user only types the table/column names. */
function snippetReference(name: string, content: string): string {
  const keys = [...new Set([...content.matchAll(ARG_RE)].map((m) => m[1]))];
  if (keys.length === 0) return `{{snippet: ${name}}}`;
  return `{{snippet: ${name}(${keys.map((k) => `${k}=`).join(", ")})}}`;
}

/** Manage reusable SQL snippets and drop `{{snippet: name}}` into the query. Editing a snippet
 *  updates every query that uses it. */
export function SnippetsDialog({
  open,
  onClose,
  workspaceId,
  onInsert,
}: {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  onInsert: (text: string) => void;
}): ReactNode {
  const snippets = useSnippets(workspaceId);
  const save = useSaveSnippet(workspaceId);
  const remove = useDeleteSnippet(workspaceId);

  const [editing, setEditing] = useState<Snippet | null>(null);
  const [name, setName] = useState("");
  const [content, setContent] = useState("");
  const [description, setDescription] = useState("");

  const startNew = (): void => {
    setEditing(null);
    setName("");
    setContent("");
    setDescription("");
  };
  const startEdit = (snippet: Snippet): void => {
    setEditing(snippet);
    setName(snippet.name);
    setContent(snippet.content);
    setDescription(snippet.description ?? "");
  };

  const valid = NAME_RE.test(name) && content.trim().length > 0;

  const onSave = async (): Promise<void> => {
    if (!valid) return;
    try {
      await save.mutateAsync({
        id: editing?.id ?? null,
        body: { name, content, description: description.trim() || null },
      });
      toast.success(editing === null ? "Snippet created" : "Snippet updated");
      startNew();
    } catch (error) {
      toast.error(errorText(error).title, { description: errorText(error).detail });
    }
  };

  const onDelete = async (snippet: Snippet): Promise<void> => {
    try {
      await remove.mutateAsync(snippet.id);
      if (editing?.id === snippet.id) startNew();
      toast.success("Snippet deleted");
    } catch (error) {
      toast.error(errorText(error).title);
    }
  };

  const list = snippets.data ?? [];

  return (
    <Dialog open={open} onClose={onClose} title="SQL snippets" width="max-w-3xl">
      <div className="grid gap-4 p-4 sm:grid-cols-[1fr_1.2fr]">
        <div className="flex min-h-0 flex-col gap-2">
          <div className="flex items-center justify-between px-1">
            <p className="text-xs font-medium text-muted-foreground">Snippets</p>
            <button
              type="button"
              onClick={startNew}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs text-accent-ink hover:bg-control"
            >
              <PlusIcon size={12} /> New
            </button>
          </div>
          <ul className="flex max-h-72 flex-col gap-1 overflow-auto">
            {list.length === 0 ? (
              <li className="px-2 py-1 text-xs text-muted-foreground">No snippets yet.</li>
            ) : (
              list.map((snippet) => (
                <li
                  key={snippet.id}
                  className={`group flex items-center gap-1 rounded-xl px-2 py-1.5 ${editing?.id === snippet.id ? "bg-control" : "hover:bg-control"}`}
                >
                  <button
                    type="button"
                    onClick={() => startEdit(snippet)}
                    className="min-w-0 flex-1 text-left"
                    title={snippet.content}
                  >
                    <span className="block truncate font-mono text-xs text-accent-ink">
                      {snippet.name}
                    </span>
                    {snippet.description ? (
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {snippet.description}
                      </span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onInsert(snippetReference(snippet.name, snippet.content));
                      onClose();
                    }}
                    className="shrink-0 rounded-full px-2 py-0.5 text-[11px] text-accent-ink opacity-0 group-hover:opacity-100"
                    title="Insert into the query"
                  >
                    Insert
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDelete(snippet)}
                    aria-label={`Delete ${snippet.name}`}
                    className="shrink-0 rounded-full px-1.5 py-0.5 text-[11px] text-muted-foreground opacity-0 hover:text-destructive group-hover:opacity-100"
                  >
                    Delete
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>

        <div className="flex flex-col gap-3">
          <p className="px-1 text-xs font-medium text-muted-foreground">
            {editing === null ? "New snippet" : `Editing ${editing.name}`}
          </p>
          <Field label="Name" hint="letters, numbers and _ — referenced as {{snippet: name}}">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. active_users"
              aria-invalid={name.length > 0 && !NAME_RE.test(name)}
            />
          </Field>
          <Field label="Description (optional)">
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What this fragment is"
            />
          </Field>
          <Field
            label="SQL"
            hint="Use {{arg: table}} for a table/column the caller fills in — e.g. call it as {{snippet: name(table=orders, ts=created)}}."
          >
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="status = 'active' and deleted_at is null"
              rows={5}
              className="w-full resize-y rounded-2xl border border-border bg-card-solid p-3 font-mono text-xs"
            />
          </Field>
          <div className="flex items-center gap-2">
            <Button variant="primary" onClick={() => void onSave()} disabled={!valid || save.isPending}>
              {editing === null ? "Create snippet" : "Save changes"}
            </Button>
            {editing !== null ? (
              <Button
                onClick={() => {
                  onInsert(snippetReference(editing.name, content));
                  onClose();
                }}
              >
                Insert
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
