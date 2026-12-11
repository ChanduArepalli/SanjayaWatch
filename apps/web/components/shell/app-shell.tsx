"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { errorText } from "@/components/feedback/problem";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, selectChevron } from "@/components/ui/field";
import {
  BookIcon,
  ChartIcon,
  DatabaseIcon,
  GridIcon,
  LockIcon,
  LogsIcon,
  ClockIcon,
  PaletteIcon,
  QueryIcon,
} from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n/en";
import { useCreateEnvironment, useEnvironments, useWorkspace } from "@/lib/queries/workspaces";
import { routes, switchEnvironmentPath, useRouteIds } from "@/lib/routes";

import { DisplayProvider } from "@/lib/display/context";

import { AccentStyle } from "./accent-style";
import { DisplayDialog } from "./display-dialog";
import { ThemeDialog } from "./theme-dialog";
import { ThemeToggle } from "./theme-toggle";

const ADD = "__add__";

type NavItem = { href: string; label: string; icon: (p: { size?: number }) => ReactNode };

function navItems(workspaceId: string, environmentId: string): NavItem[] {
  return [
    { href: routes.dashboards(workspaceId, environmentId), label: t.nav.dashboards, icon: GridIcon },
    { href: routes.questions(workspaceId, environmentId), label: t.nav.questions, icon: ChartIcon },
    { href: routes.newQuestion(workspaceId, environmentId), label: t.nav.explore, icon: QueryIcon },
    {
      href: routes.connections(workspaceId, environmentId),
      label: t.nav.connections,
      icon: DatabaseIcon,
    },
    { href: routes.logs(workspaceId, environmentId), label: t.nav.logs, icon: LogsIcon },
    { href: routes.guide(workspaceId, environmentId), label: t.nav.guide, icon: BookIcon },
  ];
}

function isActive(pathname: string, href: string): boolean {
  if (href.endsWith("/new")) return pathname === href;
  if (href.endsWith("/questions")) {
    return pathname === href || (pathname.startsWith(`${href}/`) && !pathname.endsWith("/new"));
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLinks({ orientation }: { orientation: "sidebar" | "bar" }): ReactNode {
  const { workspaceId, environmentId } = useRouteIds();
  const pathname = usePathname();
  const items = navItems(workspaceId, environmentId);
  return (
    <nav
      aria-label="Main"
      className={cn("flex gap-1", orientation === "sidebar" ? "flex-col" : "flex-wrap")}
    >
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-full px-3.5 py-2.5 text-sm font-medium transition",
              orientation === "bar" && "py-2",
              active
                ? "bg-card-solid text-foreground shadow-sm"
                : "text-muted-foreground hover:bg-control hover:text-foreground",
            )}
          >
            <Icon size={18} />
            <span className={cn(orientation === "bar" && "hidden sm:inline")}>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function EnvironmentSwitcher(): ReactNode {
  const { workspaceId, environmentId } = useRouteIds();
  const environments = useEnvironments(workspaceId);
  const create = useCreateEnvironment(workspaceId);
  const router = useRouter();
  const pathname = usePathname();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [isProtected, setProtected] = useState(false);
  const current = environments.data?.find((e) => e.id === environmentId);

  return (
    <>
      <div className="glass flex items-center gap-2 rounded-full py-1 pr-2 pl-3">
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ background: current?.color ?? "var(--muted-foreground)" }}
        />
        <label className="flex items-center">
          <span className="sr-only">{t.nav.environment}</span>
          <select
            value={environmentId}
            onChange={(e) => {
              if (e.target.value === ADD) {
                setAdding(true);
                return;
              }
              router.push(switchEnvironmentPath(pathname, e.target.value));
            }}
            className={cn(
              selectChevron,
              "h-8 cursor-pointer bg-transparent pr-6 text-sm font-medium focus:outline-none",
            )}
          >
            {(environments.data ?? []).map((env) => (
              <option key={env.id} value={env.id}>
                {env.name}
                {env.is_protected ? " (protected)" : ""}
              </option>
            ))}
            <option value={ADD}>+ Add environment…</option>
          </select>
        </label>
        {current?.is_protected === true ? (
          <LockIcon size={14} className="text-muted-foreground" aria-label="Protected environment" />
        ) : null}
      </div>
      <Dialog open={adding} onClose={() => setAdding(false)} title="Add an environment">
        <Field label="Name" hint="For example Staging, QA or Production EU.">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <label className="flex items-center gap-2 px-1 text-sm">
          <input type="checkbox" checked={isProtected} onChange={(e) => setProtected(e.target.checked)} />
          Protected (production-like)
        </label>
        <div className="flex justify-end gap-2">
          <Button onClick={() => setAdding(false)}>Cancel</Button>
          <Button
            variant="primary"
            disabled={name.trim() === "" || create.isPending}
            onClick={() =>
              create.mutate(
                { name: name.trim(), is_protected: isProtected },
                {
                  onSuccess: (env) => {
                    setAdding(false);
                    setName("");
                    router.push(routes.connections(workspaceId, env.id));
                  },
                  onError: (error) => toast.error(errorText(error).title),
                },
              )
            }
          >
            Add environment
          </Button>
        </div>
      </Dialog>
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }): ReactNode {
  const { workspaceId, environmentId } = useRouteIds();
  const workspace = useWorkspace(workspaceId).data;
  const environments = useEnvironments(workspaceId);
  const environment = environments.data?.find((e) => e.id === environmentId);
  const [themeOpen, setThemeOpen] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);

  return (
    <div className="flex min-h-full flex-1">
      <AccentStyle color={workspace?.theme_color} />

      {/* Sidebar on wide screens */}
      <aside className="glass sticky top-0 m-3 hidden h-[calc(100vh-1.5rem)] w-60 shrink-0 flex-col gap-6 rounded-[var(--radius-card)] p-5 lg:flex">
        <Link href={routes.home()} className="flex items-center gap-3">
          <span className="orb h-9 w-9" aria-hidden="true" />
          <span className="text-lg font-semibold tracking-tight">{t.app.name}</span>
        </Link>
        <div className="flex flex-col gap-2">
          <span className="px-2 text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
            {workspace?.name ?? "General"}
          </span>
          <NavLinks orientation="sidebar" />
        </div>
        <div className="mt-auto flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setDisplayOpen(true)}
            className="flex items-center gap-2.5 rounded-full px-3.5 py-2.5 text-sm font-medium text-muted-foreground hover:bg-control hover:text-foreground"
          >
            <ClockIcon size={18} />
            Format & timezone
          </button>
          <button
            type="button"
            onClick={() => setThemeOpen(true)}
            className="flex items-center gap-2.5 rounded-full px-3.5 py-2.5 text-sm font-medium text-muted-foreground hover:bg-control hover:text-foreground"
          >
            <PaletteIcon size={18} />
            Theme colour
          </button>
          <Link
            href={routes.home()}
            className="flex items-center gap-2.5 rounded-full px-3.5 py-2.5 text-sm text-muted-foreground hover:bg-control hover:text-foreground"
          >
            <GridIcon size={18} />
            Switch workspace
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex flex-wrap items-center gap-2 px-4 py-3 lg:px-6">
          <Link href={routes.home()} className="flex items-center gap-2 lg:hidden">
            <span className="orb h-8 w-8" aria-hidden="true" />
            <span className="font-semibold">{t.app.name}</span>
          </Link>
          <EnvironmentSwitcher />
          <div className="order-last w-full lg:hidden">
            <NavLinks orientation="bar" />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDisplayOpen(true)}
              aria-label="Format & timezone"
              title="Format & timezone"
              className="glass flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:brightness-105 lg:hidden"
            >
              <ClockIcon size={18} />
            </button>
            <button
              type="button"
              onClick={() => setThemeOpen(true)}
              aria-label="Theme colour"
              title="Theme colour"
              className="glass flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:brightness-105 lg:hidden"
            >
              <PaletteIcon size={18} />
            </button>
            <ThemeToggle />
          </div>
        </header>
        <p className="mx-4 mb-1 rounded-full px-4 text-center text-xs text-muted-foreground lg:mx-6">
          {t.app.noAuthBanner}
        </p>
        <DisplayProvider
          workspace={workspace?.display_settings}
          environment={environment?.display_settings}
        >
          <main className="min-w-0 flex-1 px-4 pt-2 pb-8 lg:px-6">{children}</main>
        </DisplayProvider>
      </div>

      {workspace !== undefined ? (
        <>
          <ThemeDialog workspace={workspace} open={themeOpen} onClose={() => setThemeOpen(false)} />
          <DisplayDialog
            workspace={workspace}
            environment={environment}
            open={displayOpen}
            onClose={() => setDisplayOpen(false)}
          />
        </>
      ) : null}
    </div>
  );
}
