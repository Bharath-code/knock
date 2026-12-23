import { cn } from "cn";
import { History as HistoryIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { HistoryRow } from "../shared/inbox";
import { dot, pill, raised, type Tone } from "../shared/ui";
import { api, Blank, LoadError } from "./lib";
import { Skeleton } from "./ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";

const KIND: Record<HistoryRow["answer"], { label: string; tone: Tone }> = {
  yes: { label: "Yes", tone: "yes" },
  later: { label: "Not now", tone: "later" },
  no: { label: "No", tone: "no" },
  pass: { label: "Passed", tone: "brand" },
  expired: { label: "Missed", tone: "neutral" },
};
const FILTERS = ["all", "yes", "later", "no", "pass", "expired"] as const;
const day = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });

export const History = () => {
  const [rows, setRows] = useState<HistoryRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<string>("all");
  const load = useCallback(async () => {
    setFailed(false);
    const r = await api.inbox.history.$get().catch(() => null);
    if (!r?.ok) return setFailed(true);
    setRows(await r.json());
  }, []);
  useEffect(() => { void load(); }, [load]);
  const shown = rows?.filter((r) => filter === "all" || r.answer === filter) ?? [];
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:py-10">
      <h1 className="text-2xl">History</h1>
      <p className="mt-1 text-muted-foreground">Your last 200 closed knocks. Each one is deleted after 90 days.</p>
      <div className="mt-6">
        {failed ? <LoadError what="your history" retry={() => void load()} /> : !rows ? (
          <div className="space-y-3" aria-busy="true">{[0, 1, 2].map((n) => <Skeleton key={n} className="h-20 rounded-xl" />)}</div>
        ) : rows.length === 0 ? (
          <Blank icon={<HistoryIcon aria-hidden />} title="Nothing answered yet">Knocks move here once you answer them or their window ends.</Blank>
        ) : (
          <Tabs value={filter} onValueChange={setFilter} className="gap-4">
            <div className="-mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
              <TabsList aria-label="Filter by answer">
                {FILTERS.map((f) => (
                  <TabsTrigger key={f} value={f}>{f === "all" ? "All" : KIND[f].label}<span className="text-xs text-muted-foreground tabular">{f === "all" ? rows.length : rows.filter((r) => r.answer === f).length}</span></TabsTrigger>
                ))}
              </TabsList>
            </div>
            <TabsContent value={filter}>
              {shown.length === 0 ? <p className="py-10 text-center text-muted-foreground">None of these yet.</p> : (
                <ul className={cn(raised, "divide-y")}>
                  {shown.map((r) => (
                    <li key={r.id} className="px-5 py-4">
                      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                        <span className="flex min-w-0 items-center gap-2.5"><span className={pill(KIND[r.answer].tone)}><span aria-hidden className={dot(KIND[r.answer].tone)} />{KIND[r.answer].label}</span><span className="truncate">{r.door}</span></span>
                        <time dateTime={new Date(r.at).toISOString()} className="shrink-0">{day.format(r.at)}</time>
                      </div>
                      <p className="mt-2 line-clamp-3 text-sm break-words">{r.message}</p>
                      {r.email && <p className="mt-1.5 text-sm break-all"><a href={`mailto:${r.email}`} className="font-medium">{r.email}</a></p>}
                      {r.note && r.answer !== "expired" && <p className="mt-1.5 text-sm break-words text-muted-foreground"><span className="font-medium">Sent:</span> {r.note}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  );
};
