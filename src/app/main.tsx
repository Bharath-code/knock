import { cn } from "cn";
import { ArrowRight, Bell, Check, CheckCheck, ChevronDown, CircleUser, Clock, Copy, DoorClosed, ExternalLink, History as HistoryIcon, Inbox as InboxIcon, LogOut, MessageCircle, Plus, Settings as SettingsIcon, X } from "lucide-react";
import { StrictMode, useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { createRoot } from "react-dom/client";
import { toast } from "sonner";
import { stripLinks } from "../shared/links";
import { closureMessage } from "../shared/closure";
import { splitAround } from "../shared/chips";
import { replyLine } from "../shared/door";
import { CLOSE_MESSAGE, keyAction, minutesTaken, MOMENT_MIN, NOTE_MAX, REASONS, POLL_MS, safeProof, popUndo, pushUndo, sortCards, swipeAnswer, UNDO_MS, type UndoEntry, type InboxAnswer, type InboxCard, type MyDoor, type Reason } from "../shared/inbox";
import type { Pool } from "../shared/codes";
import { dot, notice, pill, raised, type Tone } from "../shared/ui";
import { Doors } from "./doors";
import { History } from "./history";
import { api, Blank, copy, doorUrl, errorOf, fail, useBusy } from "./lib";
import { Settings, type Account } from "./settings";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "./ui/alert-dialog";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./ui/collapsible";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { Input } from "./ui/input";
import { Kbd } from "./ui/kbd";
import { Label } from "./ui/label";
import { NativeSelect, NativeSelectOption } from "./ui/native-select";
import { Skeleton } from "./ui/skeleton";
import { Toaster } from "./ui/sonner";
import { Spinner } from "./ui/spinner";
import { Textarea } from "./ui/textarea";
import "../styles/theme.css";

const LABEL: Record<InboxAnswer | "pass", string> = { yes: "Yes", later: "Not now", no: "No", pass: "Pass" };
const KEY: Record<InboxAnswer, string> = { yes: "Y", later: "L", no: "N" };
const TONE: Record<InboxAnswer, Tone> = { yes: "yes", later: "later", no: "no" };
const ICON = { yes: Check, later: Clock, no: X };
const LEAVE: Record<InboxAnswer | "pass", string> = { yes: "slide-out-to-right-full", no: "slide-out-to-left-full", later: "slide-out-to-top-1/2", pass: "slide-out-to-bottom-1/2" };
const DAY = 86_400_000;
const SCREENS = [["inbox", "/app", "Inbox", InboxIcon], ["doors", "/app/doors", "Doors", DoorClosed], ["history", "/app/history", "History", HistoryIcon], ["settings", "/app/settings", "Settings", SettingsIcon]] as const;
type Draft = { reason?: Reason; note: string };

const due = (at: number) => {
  const d = Math.ceil((at - Date.now()) / DAY);
  return d <= 0 ? "Due today" : d === 1 ? "Due tomorrow" : `Due in ${d} days`;
};

const Fit = ({ fit }: { fit: number | null }) => {
  const t: Tone = fit == null ? "neutral" : fit >= 4 ? "yes" : fit === 3 ? "maybe" : "no";
  return (
    <span className={cn(pill(t), "tabular")}>
      <span aria-hidden className={dot(t)} />
      {fit == null ? "Not scored" : `Fit ${fit}/5`}
    </span>
  );
};

const Marked = ({ text, quote }: { text: string; quote: string | null }) => {
  const [a, b, z] = splitAround(text, quote);
  return b ? <>{a}<mark className="rounded-sm bg-brass-soft px-0.5 text-foreground">{b}</mark>{z}</> : <>{text}</>;
};

const Card = ({ c, onAnswer }: { c: InboxCard; onAnswer: (a: InboxAnswer) => void }) => {
  const start = useRef<[number, number] | null>(null);
  const [drag, setDrag] = useState<[number, number]>([0, 0]);
  const end = (e: React.PointerEvent) => {
    if (!start.current) return;
    const a = swipeAnswer(e.clientX - start.current[0], e.clientY - start.current[1]);
    start.current = null;
    setDrag([0, 0]);
    if (a) onAnswer(a);
  };
  const proof = safeProof(c.proof);
  const leaning = swipeAnswer(drag[0], drag[1]);
  const [pick, setPick] = useState<number | null>(null);
  const quote = pick === null ? null : (c.chips[pick]?.quote ?? null);
  return (
    <article
      className={cn(raised, "relative animate-rise touch-pan-y p-5 select-none sm:p-6", !start.current && "transition-transform duration-(--d-base) ease-out")}
      style={{ transform: `translate(${drag[0]}px, ${Math.min(drag[1], 0)}px) rotate(${drag[0] / 24}deg)` }}
      onPointerDown={(e) => { if ((e.target as Element).closest("a, button")) return; start.current = [e.clientX, e.clientY]; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => start.current && setDrag([e.clientX - start.current[0], e.clientY - start.current[1]])}
      onPointerUp={end}
      onPointerCancel={() => { start.current = null; setDrag([0, 0]); }}
    >
      {leaning && <p aria-hidden className={cn(pill(TONE[leaning]), "absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 text-sm shadow-e-2")}>{LABEL[leaning]}</p>}
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="inline-flex min-w-0 items-center gap-1.5 font-mono text-xs text-muted-foreground"><DoorClosed className="size-3.5 shrink-0 text-primary" aria-hidden /><span className="truncate">{c.door}</span></p>
        <p className="flex items-center gap-3 text-xs text-muted-foreground"><Fit fit={c.fit} /><span className="tabular">{due(c.expiresAt)}</span></p>
      </header>
      {c.chips.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2" aria-label="Why this fits">
          {c.chips.map((x, n) => (
            <li key={x.label}>
              <button
                type="button"
                aria-pressed={pick === n}
                onClick={() => setPick(pick === n ? null : n)}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-full border bg-card px-3 text-xs font-medium text-muted-foreground shadow-xs transition-colors hover:border-foreground/20 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:border-primary/40 aria-pressed:bg-brass-soft aria-pressed:text-brass-ink sm:min-h-9"
              >
                {x.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-lg leading-relaxed whitespace-pre-line"><Marked text={c.message} quote={quote} /></p>
      {c.answers.length > 0 && (
        <dl className="mt-5 grid gap-px overflow-hidden rounded-lg bg-border text-sm ring-1 ring-border">
          {c.answers.map((x) => (
            <div key={x.q} className="bg-muted px-4 py-3"><dt className="text-xs font-medium text-muted-foreground">{x.q}</dt><dd className="mt-0.5 break-words font-medium"><Marked text={x.a} quote={quote} /></dd></div>
          ))}
        </dl>
      )}
      {proof && (
        <a className="mt-4 inline-flex max-w-full items-center gap-1.5 text-sm" href={proof} target="_blank" rel="noreferrer noopener">
          <span className="truncate"><Marked text={proof.replace(/^https?:\/\//, "")} quote={quote?.replace(/^https?:\/\//, "") ?? null} /></span><ExternalLink className="size-3.5 shrink-0" aria-hidden />
        </a>
      )}
      {(c.spam || c.rewrote || c.passedBy) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {c.passedBy && <Badge variant="secondary">Passed by {c.passedBy}</Badge>}
          {c.spam && <Badge variant="destructive">Possible spam</Badge>}
          {c.rewrote && <Badge variant="secondary">Used AI rewrite</Badge>}
        </div>
      )}
    </article>
  );
};

const App = () => {
  const [path, setPath] = useState(location.pathname);
  const [cards, setCards] = useState<InboxCard[] | null>(null);
  const [i, setI] = useState(0);
  const [gate, setGate] = useState(false);
  // Keyed by knock, so a note written for one sender can never go to another.
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [extra, setExtra] = useState(false);
  const [leaving, setLeaving] = useState<{ card: InboxCard; a: InboxAnswer | "pass" } | null>(null);
  const { busy, run } = useBusy();
  const [booking, setBooking] = useState<string | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [pools, setPools] = useState<Pool[]>([]);
  const [doors, setDoors] = useState<MyDoor[] | null>(null);
  const [doorsFailed, setDoorsFailed] = useState(false);
  const streak = useRef({ n: 0, t0: 0 });
  const [moment, setMoment] = useState<{ n: number; m: number } | null>(null);
  const undo = useRef<UndoEntry<{ card: InboxCard; index: number; a: InboxAnswer | "pass" }>[]>([]);
  const [passOpen, setPassOpen] = useState(false);
  const [passDoor, setPassDoor] = useState("");
  const [passLink, setPassLink] = useState("");
  const [passNote, setPassNote] = useState("");
  const [ring, setRing] = useState(0);
  const [news, setNews] = useState(0);
  const screen = SCREENS.find(([, p]) => p !== "/app" && path.startsWith(p))?.[0] ?? "inbox";
  // Knocks fetched while nobody is looking at the inbox must not count as seen, or their senders and the new-knock email are told they were.
  const away = useRef(false);
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const wake = useRef(() => {});
  const fetchInbox = useCallback(() => {
    away.current = document.hidden || screenRef.current !== "inbox";
    return api.inbox.$get(undefined, away.current ? { headers: { "x-peek": "1" } } : undefined);
  }, []);

  useEffect(() => {
    const f = () => setPath(location.pathname);
    window.addEventListener("popstate", f);
    return () => window.removeEventListener("popstate", f);
  }, []);
  const navigate = useCallback((p: string) => {
    history.pushState(null, "", p);
    setPath(p);
    window.scrollTo(0, 0);
  }, []);
  const go = (p: string) => (e: MouseEvent) => { e.preventDefault(); navigate(p); };

  useEffect(() => {
    fetchInbox().then(async (r) => {
      if (r.status === 401) return setGate(true);
      setCards((await r.json()) as InboxCard[]);
    }).catch(() => fail("Couldn't load your inbox. Check your connection and reload."));
  }, [fetchInbox]);

  useEffect(() => {
    api.inbox.booking.$get().then(async (r) => r.ok && setBooking((await r.json()).url ?? "")).catch(() => {});
  }, []);

  useEffect(() => {
    api.inbox.account.$get().then(async (r) => r.ok && setAccount(await r.json())).catch(() => {});
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz) api.inbox.prefs.$put({ json: { tz } }).catch(() => {});
  }, []);

  const loadDoors = useCallback(async () => {
    const r = await api.inbox["my-doors"].$get().catch(() => null);
    setDoorsFailed(!r?.ok);
    if (r?.ok) setDoors(await r.json());
  }, []);
  useEffect(() => { void loadDoors(); }, [loadDoors]);

  const signOut = () => run("out", async () => {
    const r = await api.inbox.signout.$post({ json: { all: false } }).catch(() => null);
    if (!r?.ok) return fail(await errorOf(r, "Couldn't sign you out."));
    location.href = "/signin";
  });

  const loadPools = useCallback(async () => {
    const r = await api.inbox.codes.$get().catch(() => null);
    if (!r?.ok) return;
    setPools((await r.json()) as Pool[]);
  }, []);
  useEffect(() => { void loadPools(); }, [loadPools]);

  const cardsRef = useRef<InboxCard[]>([]);
  const iRef = useRef(0);
  const answered = useRef(new Set<string>());
  cardsRef.current = cards ?? [];
  iRef.current = i;
  const loaded = cards !== null;

  useEffect(() => {
    if (!loaded) return;
    let stop = false;
    let ids: string[] = [];
    const socks = new Map<string, WebSocket>();
    let running = false;
    let again = false;
    const refresh = async () => {
      if (running) { again = true; return; }
      running = true;
      try {
        do {
          again = false;
          const r = await fetchInbox().catch(() => null);
          if (!r?.ok || stop) return;
          const cur = cardsRef.current;
          const server = new Map(((await r.json()) as InboxCard[]).map((c) => [c.id, c]));
          const have = new Set(cur.map((c) => c.id));
          const fresh = [...server.values()].filter((c) => !have.has(c.id) && !answered.current.has(c.id));
          // A knock arrives unscored and gets its fit a moment later, so refresh scores on cards already shown.
          // Cards the server no longer lists were answered elsewhere, expired or deleted by their sender.
          const rescored = cur.filter((c) => server.has(c.id)).map((c) => { const s = server.get(c.id)!; return s.fit !== c.fit || s.spam !== c.spam ? { ...c, fit: s.fit, spam: s.spam } : c; });
          if (!fresh.length && rescored.length === cur.length && rescored.every((c, n) => c === cur[n])) continue;
          const curId = cur[iRef.current]?.id;
          const merged = sortCards([...rescored, ...fresh]);
          const at = Math.max(0, merged.findIndex((c) => c.id === curId));
          if (fresh.length) { setRing((n) => n + 1); setNews((n) => n + fresh.length); }
          cardsRef.current = merged;
          iRef.current = at;
          setCards(merged);
          setI(at);
        } while (again);
      } finally {
        running = false;
      }
    };
    const connect = (id: string) => {
      const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/inbox-live/${id}`);
      socks.set(id, ws);
      ws.onmessage = () => void refresh();
      ws.onclose = ws.onerror = () => { if (socks.get(id) === ws) socks.delete(id); };
    };
    const back = () => { if (away.current && !document.hidden && screenRef.current === "inbox") void refresh(); };
    wake.current = back;
    document.addEventListener("visibilitychange", back);
    let first = true;
    const tick = async () => {
      const r = await api.inbox.doors.$get().catch(() => null);
      if (r?.ok && !stop) ids = await r.json();
      const down = ids.filter((id) => socks.get(id)?.readyState !== WebSocket.OPEN);
      if (!first && (down.length || !ids.length)) void refresh();
      first = false;
      for (const id of down) if (!socks.has(id)) connect(id);
    };
    void tick();
    const timer = setInterval(() => void tick(), POLL_MS);
    return () => { stop = true; document.removeEventListener("visibilitychange", back); clearInterval(timer); socks.forEach((w) => w.close()); };
  }, [loaded, fetchInbox]);
  useEffect(() => wake.current(), [screen]);

  // Read from a ref so the toast's Undo button and the U key always see the latest answer.
  const undoLast = useCallback(async () => {
    const { entry, rest } = popUndo(undo.current, Date.now());
    undo.current = rest;
    toast.dismiss("undo");
    if (!entry) return;
    const u = entry.item;
    const r = await api.inbox[":id"].undo.$post({ param: { id: u.card.id } }).catch(() => null);
    if (r?.ok) { toast.dismiss(`nocode-${u.card.id}`); void loadPools(); answered.current.delete(u.card.id); streak.current.n = Math.max(0, streak.current.n - 1); setMoment(null); setCards((cs) => [...cs!.slice(0, u.index), u.card, ...cs!.slice(u.index)]); setI(u.index); }
    else fail("Too late to undo.");
    const next = rest.at(-1);
    if (next && next.until > Date.now()) toast(`Answered ${LABEL[next.item.a]}`, { id: "undo", duration: next.until - Date.now(), action: { label: "Undo", onClick: () => void undoLast() } });
  }, [loadPools]);

  const answer = useCallback(async (a: InboxAnswer) => {
    const card = cards?.[i];
    if (!card) return;
    const d = drafts[card.id];
    const started = Date.now();
    answered.current.add(card.id);
    setLeaving({ card, a });
    setCards((cs) => cs!.filter((x) => x.id !== card.id));
    setI((n) => Math.max(0, Math.min(n, (cards?.length ?? 1) - 2)));
    const r = await api.inbox[":id"].answer.$post({ param: { id: card.id }, json: { answer: a, reason: d?.reason, note: d?.note.trim() || undefined } }).catch(() => null);
    if (r?.ok) {
      const { code } = (await r.json()) as { code?: string };
      if (code === "empty") toast.warning("That door is out of invite codes. This Yes goes without one.", { id: `nocode-${card.id}`, duration: 10_000, action: { label: "Add codes", onClick: () => navigate("/app/settings") } });
      if (a === "yes") void loadPools();
      const st = streak.current;
      st.t0 ||= started;
      st.n += 1;
      if ((cards?.length ?? 1) <= 1) {
        if (st.n >= MOMENT_MIN) setMoment({ n: st.n, m: minutesTaken(Date.now() - st.t0) });
        else streak.current = { n: 0, t0: 0 };
      }
      undo.current = pushUndo(undo.current, { card, index: i, a }, Date.now());
      toast(`Answered ${LABEL[a]}`, { description: a === "yes" && card.shares ? "Their email shows in History in a few seconds." : undefined, id: "undo", duration: UNDO_MS, action: { label: "Undo", onClick: () => void undoLast() } });
      return;
    }
    answered.current.delete(card.id);
    setCards((cs) => [...cs!.slice(0, i), card, ...cs!.slice(i)]);
    setLeaving(null);
    fail(r?.status === 409 ? "That knock was already answered." : "Couldn't save your answer. Try again.");
  }, [cards, i, drafts, loadPools, undoLast, navigate]);

  // Closing always clears the form, so nothing typed for one knock is waiting under the next.
  const showPass = useCallback((open: boolean) => {
    setPassOpen(open);
    if (!open) { setPassDoor(""); setPassLink(""); setPassNote(""); }
  }, []);

  const passCard = useCallback(async () => {
    const card = cards?.[i];
    const from = { door: passDoor, link: passLink };
    const to = (passDoor || passLink).trim();
    if (!card || !to) return;
    const text = passNote.trim();
    showPass(false);
    answered.current.add(card.id);
    setLeaving({ card, a: "pass" });
    setCards((cs) => cs!.filter((x) => x.id !== card.id));
    setI((n) => Math.max(0, Math.min(n, (cards?.length ?? 1) - 2)));
    const r = await api.inbox[":id"].pass.$post({ param: { id: card.id }, json: { to, note: text } }).catch(() => null);
    if (r?.ok) {
      undo.current = pushUndo(undo.current, { card, index: i, a: "pass" }, Date.now());
      toast("Passed. The sender gets an email to confirm.", { id: "undo", duration: UNDO_MS, action: { label: "Undo", onClick: () => void undoLast() } });
      return;
    }
    answered.current.delete(card.id);
    setCards((cs) => [...cs!.slice(0, i), card, ...cs!.slice(i)]);
    setLeaving(null);
    setI(i);
    setPassDoor(from.door);
    setPassLink(from.link);
    setPassNote(text);
    setPassOpen(true);
    fail(await errorOf(r, "Couldn't pass this knock. Try again."));
  }, [cards, i, passDoor, passLink, passNote, undoLast, showPass]);

  const closeRest = () => run("close", async () => {
    const r = await api.inbox["close-rest"].$post().catch(() => null);
    if (!r?.ok) return fail("Couldn't close your knocks. Nothing was changed.");
    const { closed } = await r.json();
    setCards([]);
    streak.current = { n: 0, t0: 0 };
    undo.current = [];
    toast.dismiss("undo");
    toast.success(`Closed ${closed} ${closed === 1 ? "knock" : "knocks"}. Each sender was emailed.`);
  });

  useEffect(() => {
    if (screen !== "inbox") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.target as Element | null)?.closest?.("input, textarea, select, [role=dialog], [role=alertdialog], [role=menu], [role=listbox]")) return;
      const k = keyAction(e.key);
      const at = cards?.[i];
      if (!k) return;
      if (k.type === "move") setI((n) => Math.max(0, Math.min(n + k.by, (cards?.length ?? 1) - 1)));
      else if (k.type === "answer") void answer(k.answer);
      else if (k.type === "undo") void undoLast();
      else if (k.type === "pass" && at) { e.preventDefault(); showPass(true); }
      else if (k.type === "proof" && safeProof(at?.proof ?? null)) window.open(safeProof(at!.proof)!, "_blank", "noopener,noreferrer");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cards, i, answer, undoLast, showPass, screen]);

  // On a timer, not animationend: after the last card nothing is drawn, and a leftover would replay over the next knock.
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setLeaving(null), 300);
    return () => clearTimeout(t);
  }, [leaving]);

  const card = cards?.[i];
  const open = cards?.length ?? 0;
  const draft: Draft = (card && drafts[card.id]) || { note: "" };
  const setDraft = (d: Partial<Draft>) => card && setDrafts((all) => ({ ...all, [card.id]: { ...draft, ...d } }));
  const openDoors = doors?.filter((d) => d.open) ?? [];
  const share = openDoors.find((d) => !d.profile) ?? openDoors[0];
  const hasCode = !!card && pools.some((p) => p.free > 0 && (p.slug === "profile" ? "Your door" : p.slug) === card.door);
  const hasJoin = !!card && pools.some((p) => !!p.join && p.slug === card.door);
  useEffect(() => {
    document.title = news > 0 ? `(${news}) Doorbell` : "Doorbell";
    if (news === 0) return;
    const clear = () => { if (document.visibilityState === "visible") setNews(0); };
    const t = setInterval(clear, 8000);
    return () => clearInterval(t);
  }, [news]);
  useEffect(() => {
    if (card && moment) { setMoment(null); streak.current = { n: 0, t0: 0 }; }
  }, [card, moment]);
  const tab = "inline-flex h-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium text-muted-foreground no-underline transition-[background-color,box-shadow,color] duration-(--d-fast) hover:bg-card/70 hover:text-foreground aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:shadow-e-2 sm:h-9";

  const inbox = gate ? (
    <Blank h1 icon={<DoorClosed aria-hidden />} title="No inbox on this device" actions={<>
      <Button asChild><a href="/new">Make a door</a></Button>
      <Button asChild variant="outline"><a href="/signin">Sign in</a></Button>
      <Button asChild variant="ghost"><a href="/example">See an example</a></Button>
    </>}>Make a door to start getting knocks, or sign in if you already have one.</Blank>
  ) : cards === null ? (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-6 sm:px-6 lg:grid-cols-[20rem_1fr] lg:py-10" aria-busy="true">
      <div className="hidden space-y-2 lg:block">{[0, 1, 2].map((n) => <Skeleton key={n} className="h-16" />)}</div>
      <Skeleton className="h-64 rounded-xl" />
    </div>
  ) : !card && moment ? (
    <div className="mx-auto max-w-md px-4 py-20 text-center motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95" role="status">
      <span className="mx-auto grid size-16 place-content-center rounded-xl bg-yes-soft ring-1 ring-inset ring-yes/25 shadow-[0_0_0_8px_color-mix(in_oklab,var(--yes)_8%,transparent)]"><CheckCheck className="size-8 text-yes" aria-hidden /></span>
      <h1 className="mt-4 text-3xl">All answered</h1>
      <p className="mt-3 text-xl font-semibold">You gave <span className="tabular">{moment.n}</span> people closure.</p>
      <p className="mt-1 text-muted-foreground">It took <span className="tabular">{moment.m}</span> {moment.m === 1 ? "minute" : "minutes"}.</p>
      <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
        <Button onClick={() => { setMoment(null); streak.current = { n: 0, t0: 0 }; }}>Back to inbox</Button>
        <Button asChild variant="outline"><a href={`/og/answered.png?n=${moment.n}&m=${moment.m}`} download="doorbell-answered.png">Download share image</a></Button>
      </div>
    </div>
  ) : !card ? (
    <Blank h1 icon={<InboxIcon aria-hidden />} title={answered.current.size ? "All answered" : "No knocks waiting"} actions={share ? <>
      <Button onClick={() => void copy(replyLine(`${doorUrl(share)}?s=reply`), "Reply line copied. Paste it under your post.")}><Copy aria-hidden />Copy reply line</Button>
      <Button asChild variant="outline"><a href="/app/doors" onClick={go("/app/doors")}>See your doors</a></Button>
    </> : doors ? <Button asChild><a href="/new"><Plus aria-hidden />Make a door</a></Button> : undefined}>
      {share ? <>Paste your link for <strong className="font-medium text-foreground">{share.name}</strong> as the first reply under your post. New knocks show up here live.</> : doors ? "You have no open door. Make one for your next post." : "New knocks show up here live."}
    </Blank>
  ) : (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-6 sm:px-6 lg:grid-cols-[20rem_minmax(0,1fr)] lg:py-10">
      <aside className="hidden lg:block" aria-label="Open knocks">
        <p className="flex items-center gap-2 px-3 text-xs font-medium text-muted-foreground">Open <span className={cn(pill("brand"), "px-1.5 py-0 tabular")}>{open}</span> best fit first</p>
        <ul className="mt-2 space-y-0.5">
          {cards.map((c, n) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => setI(n)}
                aria-current={n === i || undefined}
                className="w-full cursor-pointer rounded-lg px-3 py-2.5 text-left transition-[background-color,box-shadow] duration-(--d-fast) hover:bg-card/60 aria-[current=true]:bg-card aria-[current=true]:shadow-e-2"
              >
                <span className="flex items-center justify-between gap-3">
                  <span className="truncate font-mono text-xs text-muted-foreground">{c.door}</span>
                  <Fit fit={c.fit} />
                </span>
                <span className="mt-1 line-clamp-2 text-sm">{c.message}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <div className="mx-auto w-full max-w-2xl">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl">Inbox</h1>
          <div className="flex items-center gap-1">
            <p className="text-sm text-muted-foreground tabular" aria-live="polite">{i + 1} of {open}</p>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" className="-mr-3" disabled={busy === "close"}>{busy === "close" && <Spinner />}Close all</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Close {open} open {open === 1 ? "knock" : "knocks"}?</AlertDialogTitle>
                  <AlertDialogDescription>Each sender gets this message by email. This can't be undone.</AlertDialogDescription>
                </AlertDialogHeader>
                <blockquote className="rounded-md bg-muted px-4 py-3 text-sm">{CLOSE_MESSAGE}</blockquote>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction variant="destructive" onClick={() => void closeRest()}>Close all</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
        <div className="relative mt-2">
          <Card key={card.id} c={card} onAnswer={answer} />
          {leaving && leaving.card.id !== card.id && (
            <div key={leaving.card.id} inert aria-hidden className={cn("pointer-events-none absolute inset-x-0 top-0 z-10 animate-out fade-out fill-mode-forwards duration-300 motion-reduce:hidden [&>article]:animate-none", LEAVE[leaving.a])}>
              <Card c={leaving.card} onAnswer={() => {}} />
            </div>
          )}
        </div>

        <div className="sticky bottom-3 z-10 mt-4 grid grid-cols-3 gap-1.5 rounded-xl bg-card/90 p-1.5 shadow-e-3 backdrop-blur-md">
          {(["no", "later", "yes"] as const).map((a) => {
            const Icon = ICON[a];
            return (
            <Button key={a} variant={a === "yes" ? "default" : "ghost"} className={cn("rounded-lg", a === "no" && "text-foreground hover:bg-no-soft hover:text-no-ink", a === "later" && "text-foreground hover:bg-later-soft hover:text-later-ink")} onClick={() => void answer(a)}>
              <Icon aria-hidden className={cn(a === "no" && "text-destructive", a === "later" && "text-later")} />
              {LABEL[a]}
              <Kbd className={cn("max-sm:hidden", a === "yes" && "bg-primary-foreground/20 text-primary-foreground")} aria-hidden>{KEY[a]}</Kbd>
            </Button>
            );
          })}
        </div>
        {!card.shares && booking === "" && !hasCode && !hasJoin && !account?.share && (
          <p className="mt-3 text-sm text-muted-foreground">This knock came before emails were shared, so a Yes leads nowhere yet. <a href="/app/settings" onClick={go("/app/settings")}>Add a booking link or share your email</a>. Links and emails typed in a message are removed.</p>
        )}
        <Collapsible open={extra} onOpenChange={setExtra} className="mt-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <CollapsibleTrigger asChild>
              <Button variant="ghost" className="group -ml-3"><ChevronDown aria-hidden className="transition-transform duration-(--d-base) group-data-[state=open]:rotate-180" />Add a reason or message{(draft.reason || draft.note.trim()) && <><span aria-hidden className={dot("brand")} /><span className="sr-only">, added</span></>}</Button>
            </CollapsibleTrigger>
            <Button variant="ghost" className="-mr-3 max-sm:-ml-3" onClick={() => showPass(true)}>Pass to a better door<ArrowRight aria-hidden /></Button>
          </div>
          <CollapsibleContent className={cn(raised, "mt-3 space-y-5 p-5 sm:p-6")}>
          <fieldset>
            <legend className="text-sm font-medium">Reason</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {(Object.keys(REASONS) as Reason[]).map((r) => (
                <Button key={r} type="button" size="sm" variant="outline" aria-pressed={draft.reason === r} onClick={() => setDraft({ reason: draft.reason === r ? undefined : r })}
                  className="rounded-full text-muted-foreground aria-pressed:border-primary/40 aria-pressed:bg-brass-soft aria-pressed:text-brass-ink">
                  {REASONS[r]}
                </Button>
              ))}
            </div>
          </fieldset>
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="note">Message to sender</Label>
              <span className="font-mono text-xs text-muted-foreground tabular">{draft.note.length}/{NOTE_MAX}</span>
            </div>
            <Textarea id="note" value={draft.note} maxLength={NOTE_MAX} rows={2} placeholder="Leave empty to send the default" onChange={(e) => setDraft({ note: e.target.value })} />
            {stripLinks(draft.note).includes("[link removed]") && (
              <p role="status" className="text-sm break-words text-muted-foreground">Links and email addresses are removed. The sender will read: <span className="text-foreground">{stripLinks(draft.note)}</span></p>
            )}
            <details className="pt-1 text-sm">
              <summary className="cursor-pointer text-muted-foreground transition-colors hover:text-foreground">See the default messages</summary>
              <dl className="mt-2 space-y-2 text-muted-foreground">
                <div><dt className="font-medium text-foreground">No</dt><dd>{closureMessage(card.template, "no")}</dd></div>
                <div><dt className="font-medium text-foreground">Not now</dt><dd>{closureMessage(card.template, "later")}</dd></div>
              </dl>
            </details>
          </div>
          </CollapsibleContent>
        </Collapsible>
        <Dialog open={passOpen} onOpenChange={showPass}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Pass to a better door</DialogTitle>
              <DialogDescription>The sender gets an email and nothing is shared with the other door until they tap to confirm. You will not answer this knock again.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              {openDoors.length > 0 && (
                <div className="space-y-1.5">
                  <Label htmlFor="pass-door">One of your doors</Label>
                  <NativeSelect id="pass-door" className="w-full" value={passDoor} onChange={(e) => setPassDoor(e.target.value)}>
                    <NativeSelectOption value="">Paste a link instead</NativeSelectOption>
                    {openDoors.map((d) => <NativeSelectOption key={d.doorId} value={d.doorId}>{d.name}</NativeSelectOption>)}
                  </NativeSelect>
                </div>
              )}
              {!passDoor && (
                <div className="space-y-1.5">
                  <Label htmlFor="pass-link">Door link</Label>
                  <Input id="pass-link" value={passLink} placeholder="https://…/d/handle/slug" maxLength={300} onChange={(e) => setPassLink(e.target.value)} />
                </div>
              )}
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <Label htmlFor="pass-note">One-line note <span className="font-normal text-muted-foreground">(optional)</span></Label>
                  <span className="font-mono text-xs text-muted-foreground tabular">{passNote.length}/{NOTE_MAX}</span>
                </div>
                <Input id="pass-note" value={passNote} maxLength={NOTE_MAX} placeholder="Why that door fits better" onChange={(e) => setPassNote(e.target.value)} />
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
              <Button disabled={!(passDoor || passLink.trim())} onClick={() => void passCard()}>Pass it on</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <p className="mt-4 hidden items-center justify-center gap-1.5 text-xs text-muted-foreground lg:flex">
          <Kbd>J</Kbd><Kbd>K</Kbd> move · <Kbd>P</Kbd> pass · <Kbd>O</Kbd> open link · <Kbd>U</Kbd> undo
        </p>
      </div>
    </div>
  );

  const nav = gate ? null : SCREENS.map(([id, to, label, Icon]) => (
    <a key={id} href={to} onClick={go(to)} aria-current={screen === id ? "page" : undefined} className={cn(tab, "max-sm:gap-1.5 max-sm:px-1")}>
      <Icon className="size-4 max-sm:hidden" aria-hidden />{label}
      {id === "inbox" && open > 0 && <Badge className="h-5 min-w-5 rounded-full px-1.5 tabular">{open}</Badge>}
    </a>
  ));

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 sm:px-6">
          <a href="/" aria-label="Doorbell" className="mr-2 inline-flex items-center gap-2 font-display text-lg font-semibold tracking-tight text-foreground no-underline hover:text-foreground">
            <DoorClosed className="size-5 text-primary" aria-hidden />
            Doorbell
          </a>
          <Bell key={ring} className={cn("size-4 text-primary", ring > 0 && "motion-safe:animate-ring")} aria-hidden />
          <p role="status" aria-live="polite" className={news > 0 ? "text-xs font-medium text-muted-foreground" : "sr-only"}>{news > 0 ? `${news} new ${news === 1 ? "knock" : "knocks"}` : ""}</p>
          <nav aria-label="App" className="hidden items-center gap-1 sm:flex">{nav}</nav>
          {!gate && <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="ml-auto" aria-label="Account"><CircleUser aria-hidden className="size-5" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuLabel className="font-normal">
                {account?.handle && <span className="block truncate font-medium">@{account.handle}</span>}
                <span className="block truncate text-muted-foreground">{account?.email ?? "No email added"}</span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild><a href="/new" className="text-foreground no-underline"><Plus aria-hidden />Make a door</a></DropdownMenuItem>
              <DropdownMenuItem asChild><a href={`/feedback?from=${encodeURIComponent(location.pathname)}`} className="text-foreground no-underline"><MessageCircle aria-hidden />Talk to Bharath</a></DropdownMenuItem>
              {account?.email && <DropdownMenuItem disabled={busy === "out"} onSelect={() => void signOut()}><LogOut aria-hidden />Sign out</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>}
        </div>
        {!gate && <nav aria-label="App" className="grid grid-cols-4 gap-1 px-2 pb-1.5 sm:hidden">{nav}</nav>}
      </header>

      <main className="overflow-x-clip">
        {!gate && screen === "inbox" && account && !account.email && (
          <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6">
            <p className={cn(notice, "flex flex-wrap items-center justify-between gap-x-4 gap-y-1")}><span>No one emails you when a knock arrives.</span><a href="/app/settings" onClick={go("/app/settings")} className="font-medium">Add your email</a></p>
          </div>
        )}
        {gate || screen === "inbox" ? inbox
          : screen === "doors" ? <Doors doors={doors} failed={doorsFailed} reload={loadDoors} />
          : screen === "history" ? <History />
          : <Settings account={account} setAccount={setAccount} booking={booking} setBooking={setBooking} pools={pools} loadPools={loadPools} />}
      </main>
      <Toaster position="top-center" offset={68} mobileOffset={{ top: 116 }} />
    </div>
  );
};

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
