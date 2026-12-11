"use client";

import { api } from "@/lib/api/fetcher";
import type { components } from "@/lib/api/schema";

export type Bundle = components["schemas"]["Bundle"];
export type ImportResult = components["schemas"]["ImportResult"];

function safeName(name: string): string {
  return name.replace(/[^A-Za-z0-9 _-]+/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "export";
}

/** Fetch an export bundle and save it as a .json file in the browser. */
export async function downloadBundle(path: string, baseName: string): Promise<void> {
  const bundle = await api<Bundle>(path);
  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${safeName(baseName)}.sanjayawatch.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Read and parse a user-selected JSON file. */
export async function readBundleFile(file: File): Promise<unknown> {
  const text = await file.text();
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error("That file is not valid JSON.");
  }
}

export async function importBundle(path: string, bundle: unknown): Promise<ImportResult> {
  return api<ImportResult>(path, "POST", bundle);
}
