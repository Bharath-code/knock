import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { Pool } from "../shared/codes";
import { notice } from "../shared/ui";
import { api, errorOf, fail, Field, Section, useBusy } from "./lib";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { NativeSelect, NativeSelectOption } from "./ui/native-select";
import { Skeleton } from "./ui/skeleton";
import { Spinner } from "./ui/spinner";
import { Switch } from "./ui/switch";
import { Textarea } from "./ui/textarea";

export type Account = { email: string | null; handle: string | null; digest: boolean; alerts: boolean; share: boolean };
type Props = {
  account: Account | null; setAccount: (f: (a: Account | null) => Account | null) => void;
  booking: string | null; setBooking: (s: string) => void;
  pools: Pool[]; loadPools: () => Promise<void>;
};

export const Settings = ({ account, setAccount, booking, setBooking, pools, loadPools }: Props) => {
  const { busy, run } = useBusy();
  const [emailIn, setEmailIn] = useState("");
  const [link, setLink] = useState(booking ?? "");
  const [picked, setPicked] = useState("");
  const [codeText, setCodeText] = useState("");
  const poolDoor = picked || pools[0]?.doorId || "";
  const posts = pools.filter((p) => p.slug !== "profile");
  const [joinPick, setJoinPick] = useState("");
  const [joinIn, setJoinIn] = useState<string | null>(null);
  const joinDoor = posts.find((p) => p.doorId === joinPick) ?? posts[0];
  const join = joinIn ?? joinDoor?.join ?? "";
  useEffect(() => { if (booking !== null) setLink(booking); }, [booking]);
  const wait = (k: string) => (busy === k ? <Spinner /> : null);

  const setPref = (k: "alerts" | "digest" | "share", on: boolean) => run(k, async () => {
    const r = await api.inbox.prefs.$put({ json: { [k]: on } }).catch(() => null);
    if (!r?.ok) return fail("Couldn't save that setting. Try again.");
    setAccount((a) => a && { ...a, [k]: on });
    toast.success(k === "share" ? (on ? "People you say Yes to get your email." : "Your email stays private.") : k === "alerts" ? (on ? "New-knock emails on." : "New-knock emails off.") : on ? "Daily digest on. It arrives around 8:00 your time on days with new knocks." : "Daily digest off.");
  });
  const sendEmail = () => run("email", async () => {
    const r = await api.inbox.email.$post({ json: { email: emailIn } }).catch(() => null);
    if (!r?.ok) return fail(await errorOf(r, "Couldn't send the link."));
    toast.success("Check your email and open the link to confirm it.");
  });
  const signOut = (all: boolean) => run(all ? "out-all" : "out", async () => {
    const r = await api.inbox.signout.$post({ json: { all } }).catch(() => null);
    if (!r?.ok) return fail(await errorOf(r, "Couldn't sign you out."));
    location.href = "/signin";
  });
  const saveBooking = () => run("booking", async () => {
    const r = await api.inbox.booking.$put({ json: { url: link } }).catch(() => null);
    if (!r?.ok) return fail(r?.status === 400 ? "Use an https link on cal.com or calendly.com." : "Couldn't save your booking link.");
    const url = (await r.json()).url ?? "";
    setBooking(url);
    toast.success(url ? "Booking link saved. Senders you say Yes to will get it." : "Booking link removed.");
  });
  const saveJoin = () => run("join", async () => {
    const r = await api.inbox.join.$put({ json: { doorId: joinDoor!.doorId, url: join } }).catch(() => null);
    if (!r?.ok) return fail(await errorOf(r, "Couldn't save your join link."));
    await loadPools();
    setJoinIn(null);
    toast.success(join.trim() ? "Join link saved. People you say Yes to on this door get it." : "Join link removed.");
  });
  const addCodes = () => run("codes", async () => {
    const r = await api.inbox.codes.$post({ json: { doorId: poolDoor, text: codeText } }).catch(() => null);
    if (!r?.ok) return fail(await errorOf(r, "Couldn't save your codes."));
    const { added, skipped } = (await r.json()) as { added: number; skipped: number };
    setCodeText("");
    toast.success(`Added ${added} ${added === 1 ? "code" : "codes"}${skipped ? `, skipped ${skipped} already in the pool` : ""}.`);
    await loadPools();
  });

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:py-10">
      <h1 className="text-2xl">Settings</h1>
      <p className="mt-1 text-muted-foreground">How knocks reach you, and what a Yes sends.</p>
      <div className="mt-4">
        <Section title="Email and alerts" desc="Where new knocks reach you, and how you sign in on other devices.">
          {!account ? <Skeleton className="h-24" /> : account.email ? (
            <>
              <p className="text-sm break-words">Signed in as <strong className="font-medium">{account.email}</strong>.</p>
              {([
                ["alerts", "New-knock email", "Within a few minutes of a knock you haven't seen, at most one an hour."],
                ["digest", "Daily digest", "One email around 8:00 your time on days with new knocks, and a weekly count on Mondays."],
                ["share", "Share my email on Yes", "People you say Yes to can reply to you directly. You see theirs either way, for knocks that agreed to it. Turning this on also shows it on the status page of people you already said Yes to."],
              ] as const).map(([k, title, desc]) => (
                <div key={k} className="flex items-start justify-between gap-4 border-t pt-4">
                  <div>
                    <Label htmlFor={k}>{title}</Label>
                    <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
                  </div>
                  <Switch id={k} className="mt-1" checked={account[k]} disabled={busy === k} onCheckedChange={(v) => void setPref(k, v)} />
                </div>
              ))}
              <div className="flex flex-wrap gap-3 border-t pt-4">
                <Button variant="outline" disabled={busy === "out"} onClick={() => void signOut(false)}>{wait("out")}Sign out</Button>
                <Button variant="destructive-outline" disabled={busy === "out-all"} onClick={() => void signOut(true)}>{wait("out-all")}Sign out everywhere</Button>
              </div>
            </>
          ) : (
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void sendEmail(); }}>
              <p className={notice}>Without an email, nobody tells you when a knock arrives, and this browser is the only way into your inbox.</p>
              <Field id="email" label="Email">
                <Input id="email" type="email" required value={emailIn} maxLength={254} autoComplete="email" onChange={(e) => setEmailIn(e.target.value)} />
              </Field>
              <Button type="submit" disabled={!emailIn.trim() || busy === "email"}>{wait("email")}Send confirmation link</Button>
            </form>
          )}
        </Section>

        <Section title="Booking link" desc="Sent with every Yes, so the sender can book a call.">
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void saveBooking(); }}>
            <Field id="booking" label="Cal.com or Calendly link">
              <Input id="booking" type="url" value={link} maxLength={300} placeholder="https://cal.com/you/15min" onChange={(e) => setLink(e.target.value)} />
            </Field>
            <Button type="submit" variant="outline" disabled={busy === "booking" || link === (booking ?? "")}>{wait("booking")}Save link</Button>
          </form>
        </Section>

        <Section title="Invite codes" desc="Each Yes emails one unused code to that sender. Codes never appear in your inbox.">
          {pools.length === 0 ? <p className="text-sm text-muted-foreground">No open doors. <a href="/new">Make a door</a></p> : (
            <>
              <Field id="pool" label="Door">
                <NativeSelect id="pool" value={poolDoor} onChange={(e) => setPicked(e.target.value)} className="w-full">
                  {pools.map((p) => <NativeSelectOption key={p.doorId} value={p.doorId}>{p.slug === "profile" ? "Your profile door" : p.slug} · {p.free} left of {p.total}</NativeSelectOption>)}
                </NativeSelect>
              </Field>
              <Field id="codes" label="Codes, one per line">
                <Textarea id="codes" value={codeText} rows={4} onChange={(e) => setCodeText(e.target.value)} />
              </Field>
              <Field id="csv" label={<span className="font-normal text-muted-foreground">Or choose a CSV</span>}>
                <Input id="csv" type="file" accept=".csv,.txt,text/csv,text/plain" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCodeText(await f.text()); }} />
              </Field>
              <Button variant="outline" disabled={!codeText.trim() || busy === "codes"} onClick={() => void addCodes()}>{wait("codes")}Add codes</Button>
            </>
          )}
        </Section>

        <Section title="Join link" desc="For a beta or a group. Sent with every Yes on that door, instead of your booking link.">
          {!joinDoor ? <p className="text-sm text-muted-foreground">No open post doors. <a href="/new">Make a door</a></p> : (
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void saveJoin(); }}>
              <Field id="join-door" label="Door">
                <NativeSelect id="join-door" value={joinDoor.doorId} onChange={(e) => { setJoinPick(e.target.value); setJoinIn(null); }} className="w-full">
                  {posts.map((p) => <NativeSelectOption key={p.doorId} value={p.doorId}>{p.slug}</NativeSelectOption>)}
                </NativeSelect>
              </Field>
              <Field id="join" label="TestFlight, Google Play or Google Groups link">
                <Input id="join" type="url" value={join} maxLength={300} placeholder="https://testflight.apple.com/join/…" onChange={(e) => setJoinIn(e.target.value)} />
              </Field>
              <Button type="submit" variant="outline" disabled={busy === "join" || join === (joinDoor.join ?? "")}>{wait("join")}Save link</Button>
            </form>
          )}
        </Section>

        <Section title="Audit log" desc="Every answer, bulk close and settings change, with who and when.">
          <Button variant="outline" asChild><a href="/api/inbox/audit.csv" download>Download CSV</a></Button>
        </Section>
      </div>
    </div>
  );
};
