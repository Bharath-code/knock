import { cn } from "cn";
import { hc } from "hono/client";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { raised } from "../shared/ui";
import type { MyDoor } from "../shared/inbox";
import type { Api } from "../worker";
import { Button } from "./ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia } from "./ui/empty";
import { Label } from "./ui/label";

export const api = hc<Api>("/api");
export const fail = (m: string) => toast.error(m);
export const errorOf = async (r: { json: () => Promise<unknown> } | null, fallback: string) => ((await r?.json().catch(() => null)) as { error?: string } | null)?.error ?? fallback;

export const useBusy = () => {
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (k: string, fn: () => Promise<unknown>) => {
    setBusy(k);
    try { await fn(); } finally { setBusy(null); }
  };
  return { busy, run };
};

export const copy = async (text: string, done: string) => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error("Your browser blocked copying. Select and copy this:", { description: text, duration: 15_000 });
  }
};
export const doorUrl = (d: MyDoor) => `${location.origin}${d.path}`;

export const Section = ({ title, desc, children }: { title: string; desc: string; children: ReactNode }) => (
  <section className="grid gap-4 py-5 sm:grid-cols-[minmax(0,13rem)_1fr] sm:gap-8">
    <div className="sm:pt-5">
      <h2 className="text-lg">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
    </div>
    <div className={cn(raised, "min-w-0 space-y-3 p-5")}>{children}</div>
  </section>
);

export const Field = ({ id, label, children }: { id: string; label: ReactNode; children: ReactNode }) => (
  <div className="space-y-1.5"><Label htmlFor={id}>{label}</Label>{children}</div>
);

export const Blank = ({ icon, title, h1, children, actions }: { icon: ReactNode; title: string; h1?: boolean; children: ReactNode; actions?: ReactNode }) => {
  const H = h1 ? "h1" : "h2";
  return (
    <Empty className="mx-auto max-w-lg py-16">
      <EmptyHeader>
        <EmptyMedia className={cn(raised, "size-12 rounded-xl text-primary [&_svg]:size-6")}>{icon}</EmptyMedia>
        <H className="text-2xl">{title}</H>
        <EmptyDescription className="text-base">{children}</EmptyDescription>
      </EmptyHeader>
      {actions && <EmptyContent className="flex-row flex-wrap justify-center gap-3">{actions}</EmptyContent>}
    </Empty>
  );
};

export const LoadError = ({ what, retry }: { what: string; retry: () => void }) => (
  <div role="alert" className={cn(raised, "flex flex-wrap items-center justify-between gap-3 p-5")}>
    <p className="text-sm">Couldn't load {what}. Check your connection.</p>
    <Button variant="outline" onClick={retry}>Try again</Button>
  </div>
);
