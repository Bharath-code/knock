import { cn } from "cn";
import { ChevronDown, Copy, DoorClosed, DoorOpen, ExternalLink, Link as LinkIcon, Plus } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { toast } from "sonner";
import { replyLine } from "../shared/door";
import type { MyDoor } from "../shared/inbox";
import { dot, pill, raised } from "../shared/ui";
import { api, Blank, copy, doorUrl, errorOf, fail, Field, LoadError, useBusy } from "./lib";
import { Button } from "./ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./ui/collapsible";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Skeleton } from "./ui/skeleton";
import { Spinner } from "./ui/spinner";
import { Switch } from "./ui/switch";

const hours = (h: number | null) => (h === null ? "No data yet" : h < 1 ? "Under 1 hour" : h < 48 ? `${Math.round(h)} ${Math.round(h) === 1 ? "hour" : "hours"}` : `${Math.round(h / 24)} days`);

const Stat = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="bg-card px-4 py-3">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="mt-0.5 text-sm font-medium tabular">{children}</dd>
  </div>
);

const DoorCard = ({ d, reload }: { d: MyDoor; reload: () => Promise<void> }) => {
  const { busy, run } = useBusy();
  const url = doorUrl(d);
  const setOpen = (open: boolean, undo = true) => run("open", async () => {
    const r = await api.inbox.doors[":doorId"].$put({ param: { doorId: d.doorId }, json: { open } }).catch(() => null);
    if (!r?.ok) return fail(await errorOf(r, `Couldn't ${open ? "reopen" : "close"} that door. Try again.`));
    await reload();
    toast.success(
      open ? "Door reopened. It takes knocks again." : d.waiting ? `Door closed. ${d.waiting} waiting ${d.waiting === 1 ? "knock stays" : "knocks stay"} in your inbox.` : "Door closed. No new knocks.",
      undo ? { action: { label: "Undo", onClick: () => void setOpen(!open, false) } } : undefined,
    );
  });
  const toggle = (kind: "badges" | "listed", on: boolean) => run(kind, async () => {
    const r = await api.inbox[kind][":doorId"].$put({ param: { doorId: d.doorId }, json: { on } }).catch(() => null);
    if (!r?.ok) return fail("Couldn't save that setting. Try again.");
    await reload();
    toast.success(kind === "badges" ? (on ? "Badge on. It appears once you qualify." : "Badge off.") : on ? "Listed once you qualify." : "Unlisted.");
  });
  return (
    <li className={cn(raised, "overflow-hidden")}>
      <div className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-xl break-words">{d.name}</h2>
            <p className="mt-1 truncate text-sm text-muted-foreground">{d.path}</p>
          </div>
          <span className={pill(d.open ? "yes" : "neutral")}><span aria-hidden className={dot(d.open ? "yes" : "neutral")} />{d.open ? "Open" : "Closed"}</span>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg bg-border ring-1 ring-border sm:grid-cols-4">
          <Stat label="Waiting">{d.waiting}</Stat>
          <Stat label="Knocks">{d.total}</Stat>
          <Stat label="Answered">{d.rate === null ? "After 5 knocks" : `${d.rate}%`}</Stat>
          <Stat label="Typical reply">{hours(d.hours)}</Stat>
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          {d.open && !d.profile && <Button onClick={() => void copy(replyLine(`${url}?s=reply`), "Reply line copied. Paste it under your post.")}><Copy aria-hidden />Copy reply line</Button>}
          {d.open && <Button variant="outline" onClick={() => void copy(d.profile ? `${url}?s=bio` : url, "Link copied.")}><LinkIcon aria-hidden />{d.profile ? "Copy link for your bio" : "Copy link"}</Button>}
          <Button asChild variant="outline"><a href={d.path} target="_blank" rel="noreferrer">View<ExternalLink aria-hidden /><span className="sr-only">{d.name} in a new tab</span></a></Button>
          <Button variant={d.open ? "ghost" : "outline"} disabled={busy === "open"} onClick={() => void setOpen(!d.open)}>
            {busy === "open" ? <Spinner /> : d.open ? <DoorClosed aria-hidden /> : <DoorOpen aria-hidden />}{d.open ? "Close door" : "Reopen door"}
          </Button>
        </div>
      </div>
      {d.open && (
        <Collapsible className="border-t">
          <CollapsibleTrigger className="group flex min-h-11 w-full cursor-pointer items-center justify-between px-5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-offset-[-2px]">
            Badge and template gallery
            <ChevronDown className="size-4 transition-transform duration-(--d-base) group-data-[state=open]:rotate-180" aria-hidden />
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-4 px-5 pt-1 pb-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <Label htmlFor={`badge-${d.doorId}`}>Answer-rate badge</Label>
                <p className="mt-1 text-sm text-muted-foreground">
                  {d.shown ? `Showing ${d.pct}%.` : d.optin ? (d.pct === null ? "Hidden for now: needs 10 closed knocks." : `Hidden for now: ${d.pct}% is under 80%.`) : "Shows your 90-day rate on your bio or site, once you have 10 knocks and answer 80% or more."}
                </p>
              </div>
              <Switch id={`badge-${d.doorId}`} className="mt-1" checked={d.optin} disabled={busy === "badges"} onCheckedChange={(v) => void toggle("badges", v)} />
            </div>
            {d.shown && (
              <div className="grid gap-3">
                <Field id={`embed-${d.doorId}`} label="Embed (Markdown)">
                  <Input id={`embed-${d.doorId}`} readOnly value={`[![Doorbell](${location.origin}/d/${d.path.split("/")[2]}/${d.slug}/badge.svg)](${url})`} onFocus={(e) => e.currentTarget.select()} />
                </Field>
                <Field id={`bio-${d.doorId}`} label="Bio text">
                  <Input id={`bio-${d.doorId}`} readOnly value={`I answer ${d.pct}% of knocks within ${d.days} days: ${url}`} onFocus={(e) => e.currentTarget.select()} />
                </Field>
              </div>
            )}
            <div className="flex items-start justify-between gap-4 border-t pt-4">
              <div>
                <Label htmlFor={`listed-${d.doorId}`}>List in template gallery</Label>
                <p className="mt-1 text-sm text-muted-foreground">Others can copy this door's questions and window, never its knocks. Needs 80% or more.</p>
              </div>
              <Switch id={`listed-${d.doorId}`} className="mt-1" checked={d.listed} disabled={busy === "listed"} onCheckedChange={(v) => void toggle("listed", v)} />
            </div>
          </CollapsibleContent>
        </Collapsible>
      )}
    </li>
  );
};

export const Doors = ({ doors, failed, reload }: { doors: MyDoor[] | null; failed: boolean; reload: () => Promise<void> }) => {
  useEffect(() => { void reload(); }, [reload]);
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl">Doors</h1>
        <Button asChild variant={doors?.length ? "outline" : "default"}><a href="/new"><Plus aria-hidden />Make a door</a></Button>
      </div>
      <p className="mt-1 text-muted-foreground">One door per post. Close it when the post is done.</p>
      <div className="mt-6">
        {failed ? <LoadError what="your doors" retry={() => void reload()} /> : !doors ? (
          <div className="space-y-4" aria-busy="true">{[0, 1].map((n) => <Skeleton key={n} className="h-52 rounded-xl" />)}</div>
        ) : doors.length === 0 ? (
          <Blank icon={<DoorClosed aria-hidden />} title="No doors yet">Make one for a post and share its link. Everyone who knocks gets an answer.</Blank>
        ) : (
          <ul className="space-y-4">{doors.map((d) => <DoorCard key={d.doorId} d={d} reload={reload} />)}</ul>
        )}
      </div>
    </div>
  );
};
