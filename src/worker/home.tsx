/** @jsxImportSource hono/jsx */
import { closureMessage, expiredMessage } from "../shared/closure";
import { defaultFields, type Template } from "../shared/door";
import { FAQ } from "../shared/faq";
import { button, dot, pill, raised, type Tone } from "../shared/ui";
import { Shell } from "./door-pages";

const WHO = "Maya";
const TITLE = "Doorbell: every knock gets an answer";
const DESCRIPTION = "Posting a job, a beta or a gig? Share one link. People answer your questions, you reply Yes, Not now or No, and each of them is told.";

const at = (s: number) => ({ "--at": `${s}s` });

const DoorScene = () => (
  <svg viewBox="0 0 440 470" class="block w-full" fill="none">
    <defs>
      <linearGradient id="leaf" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--primary-top)" /><stop offset="1" stop-color="var(--primary-bottom)" /></linearGradient>
      <linearGradient id="glow" x1="0" y1="0" x2="0" y2="1"><stop stop-color="oklch(0.9 0.12 88)" /><stop offset="1" stop-color="oklch(0.96 0.06 90)" /></linearGradient>
      <linearGradient id="spill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="oklch(0.88 0.12 88)" stop-opacity=".7" /><stop offset="1" stop-color="oklch(0.88 0.12 88)" stop-opacity="0" /></linearGradient>
    </defs>
    <path d="M30 400h380" stroke="var(--input)" stroke-width="2" stroke-linecap="round" />
    <path class="scene-in" style={at(2.7)} d="M166 401h148l58 66H108z" fill="url(#spill)" />
    <path d="M142 400V146a98 98 0 0 1 196 0v254z" fill="var(--card)" stroke="var(--input)" stroke-width="2" />
    <path d="M158 400V148a82 82 0 0 1 164 0v252z" fill="url(#glow)" />
    <g class="scene-leaf">
      <path d="M158 400V148a82 82 0 0 1 164 0v252z" fill="url(#leaf)" />
      <path d="M178 226v-76a62 62 0 0 1 124 0v76zM178 246h124v134H178z" stroke="var(--primary-edge)" stroke-width="2.500" stroke-linejoin="round" />
      <path d="M216 292h48" stroke="var(--primary-edge)" stroke-width="7" stroke-linecap="round" />
      <circle cx="307" cy="254" r="6.500" fill="var(--card)" />
    </g>
    <g class="scene-bell">
      <rect x="358" y="222" width="28" height="44" rx="9" fill="var(--card)" stroke="var(--input)" stroke-width="2" />
      <circle cx="372" cy="244" r="7" fill="url(#leaf)" />
    </g>
    <g stroke="var(--primary)" stroke-width="2.500" stroke-linecap="round" class="scene-wave"><path d="M396 230a20 20 0 0 1 0 28" /><path d="M405 221a32 32 0 0 1 0 46" /></g>
  </svg>
);

const Step = ({ label, tone, s }: { label: string; tone: Tone; s: number }) => (
  <span class="flex items-center gap-2.5"><span class={`scene-in ${dot(tone)}`} style={at(s)} />{label}</span>
);

const Hero = () => (
  <div aria-hidden="true" class="relative mx-auto w-full max-w-[27rem] select-none pb-24 sm:pb-16">
    <DoorScene />
    <div class={`scene-in absolute bottom-0 left-0 w-[17rem] p-4 ${raised}`} style={at(0.7)}>
      <p class="flex items-center justify-between gap-2 text-xs text-muted-foreground">New knock<span class={pill("yes")}><span class={dot("yes")} />Fit 4/5</span></p>
      <p class="mt-2 text-sm leading-relaxed">5 years in Go, 100+ stars on my git tool. Could we talk this week?</p>
      <div class="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-muted p-1 text-sm font-medium">
        <span class="grid h-8 place-content-center">No</span>
        <span class="grid h-8 place-content-center">Not now</span>
        <span class="scene-press bg-button-primary grid h-8 place-content-center rounded-md text-primary-foreground">Yes</span>
      </div>
    </div>
    <div class={`scene-in absolute top-10 right-0 grid gap-1.5 px-4 py-3 text-sm ${raised}`} style={at(1.2)}>
      <span class="text-xs text-muted-foreground">What the sender sees</span>
      <Step label="Delivered" tone="neutral" s={1.4} />
      <Step label="Seen" tone="later" s={1.9} />
      <Step label="Yes" tone="yes" s={3.1} />
    </div>
  </div>
);

const replies: { id: string; label: string; tone: Tone; shown: string; on: string; subject: string; body: string; extra?: string }[] = [
  { id: "a-yes", label: "Yes", tone: "yes", shown: "group-has-[#a-yes:checked]/demo:block", on: "Answered Yes", subject: `${WHO} said yes`, body: `${WHO} said yes to your knock.`, extra: "Pick a time that works: your booking link goes here, if you added one." },
  { id: "a-later", label: "Not now", tone: "later", shown: "group-has-[#a-later:checked]/demo:block", on: "Answered Not now", subject: `${WHO} replied to your knock`, body: closureMessage("referral", "later"), extra: "They also get the date they can knock again, 90 days on, and one reminder." },
  { id: "a-no", label: "No", tone: "no", shown: "group-has-[#a-no:checked]/demo:block", on: "Answered No", subject: `${WHO} closed your knock`, body: closureMessage("referral", "no") },
  { id: "a-none", label: "No reply", tone: "neutral", shown: "group-has-[#a-none:checked]/demo:block", on: "Time ran out", subject: `${WHO} didn't get to your knock`, body: expiredMessage(WHO) },
];

const Demo = () => (
  <section aria-labelledby="demo" class="group/demo mt-24 grid items-start gap-8 sm:mt-32 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-16">
    <div>
      <h2 id="demo" class="text-3xl">Pick an answer. Read what they get.</h2>
      <p class="mt-4 text-lg text-muted-foreground">One tap for you, a polite email for them. If you never get to it, Doorbell tells them that too.</p>
      <fieldset class="mt-6">
        <legend class="sr-only">Your answer</legend>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
          {replies.map((r, i) => (
            <label class="flex h-11 cursor-pointer items-center gap-2.5 rounded-md border border-input bg-card px-4 text-sm font-medium shadow-xs transition-colors hover:bg-accent has-checked:border-primary has-checked:bg-brass-soft has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50">
              <input type="radio" name="answer" id={r.id} checked={i === 0} class="sr-only" />
              <span aria-hidden="true" class={dot(r.tone)} />{r.label}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
    <div aria-live="polite" class={`min-h-72 p-5 sm:p-7 ${raised}`}>
      {replies.map((r) => (
        <div class={`hidden motion-safe:animate-rise ${r.shown}`}>
          <p class="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">The email they get<span class={pill(r.tone)}>{r.on}</span></p>
          <p class="mt-4 border-b pb-4 font-display text-xl">{r.subject}</p>
          <p class="mt-4 leading-relaxed">{r.body}</p>
          {r.extra && <p class="mt-3 text-sm text-muted-foreground">{r.extra}</p>}
        </div>
      ))}
    </div>
  </section>
);

const mess = [
  ["hi", "-rotate-3"],
  ["Hello, any openings?", "translate-x-8 rotate-2"],
  ["Sent you my CV, pls check", "translate-x-2 -rotate-1"],
  ["Did you see my message?", "translate-x-12 rotate-3"],
  ["??", "translate-x-4 -rotate-2"],
] as const;
const sorted: [string, string, Tone][] = [
  ["5 years in Go, open source, Pune", "Fit 4/5", "yes"],
  ["Backend intern, two shipped projects", "Fit 3/5", "maybe"],
  ["Wants a design role", "Fit 1/5", "no"],
];

const Pile = () => (
  <section aria-labelledby="pile" class="mt-24 sm:mt-32">
    <h2 id="pile" class="max-w-xl text-3xl">From a pile of DMs to a list you can clear</h2>
    <p class="mt-4 max-w-xl text-lg text-muted-foreground">Your questions get asked up front, so each knock arrives with what you need to decide.</p>
    <div aria-hidden="true" class="mt-10 grid items-center gap-10 select-none md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.3fr)]">
      <div class="grid justify-items-start gap-2 pr-12">
        {mess.map(([t, c]) => <span class={`rounded-xl bg-muted px-4 py-2 text-sm text-muted-foreground ${c}`}>{t}</span>)}
      </div>
      <svg viewBox="0 0 64 24" class="w-16 text-primary max-md:rotate-90 max-md:justify-self-center" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12c12-10 22 10 34 0 6-5 12-3 22 0" /><path d="m52 5 8 7-9 6" /></svg>
      <div class={`divide-y ${raised}`}>
        {sorted.map(([t, f, tone], i) => (
          <div class="scene-list flex items-center justify-between gap-4 px-5 py-4 text-sm" style={{ "--i": i }}>
            <span class="min-w-0 font-medium">{t}</span><span class={pill(tone)}><span class={dot(tone)} />{f}</span>
          </div>
        ))}
      </div>
    </div>
  </section>
);

const uses: [Template, string, string][] = [
  ["referral", "Hiring or giving referrals", "Make a referral door"],
  ["beta", "Finding beta testers", "Make a beta door"],
  ["gig", "Hiring for a gig", "Make a gig door"],
];

const Uses = () => (
  <section aria-labelledby="uses" class="mt-24 sm:mt-32">
    <h2 id="uses" class="max-w-xl text-3xl">For posts that ask people to get in touch</h2>
    <p class="mt-4 max-w-xl text-lg text-muted-foreground">Paste the post and Doorbell suggests the questions. Change any of them.</p>
    <ul class="mt-8 divide-y border-y">
      {uses.map(([t, name, cta]) => (
        <li class="grid items-center gap-x-8 gap-y-3 py-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_11rem]">
          <h3 class="text-xl">{name}</h3>
          <p class="flex flex-wrap gap-2"><span class="sr-only">Asks: </span>{defaultFields[t].map((f) => <span class={pill("neutral")}>{f}</span>)}</p>
          <a href={`/new?t=${t}`} class={`${button({ variant: "outline" })} justify-self-start md:justify-self-stretch`}>{cta}</a>
        </li>
      ))}
    </ul>
  </section>
);

const Senders = () => (
  <section aria-labelledby="senders" class={`mt-24 grid items-center gap-8 p-6 sm:mt-32 sm:p-10 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] ${raised}`}>
    <div>
      <h2 id="senders" class="text-2xl">Writing the message instead?</h2>
      <p class="mt-3 max-w-md text-muted-foreground">Paste your DM and see what to fix before you send it. It works for any DM, with or without a door.</p>
      <a href="/check" class={`mt-6 ${button({ variant: "outline", size: "lg" })}`}>Check a DM for free</a>
    </div>
    <ul class="grid gap-3 text-sm">
      {["Short enough to read", "Has real numbers", "Links to your work", "Ends with a clear ask", "No typos"].map((t) => (
        <li class="flex items-center gap-3">
          <svg aria-hidden="true" viewBox="0 0 24 24" class="size-5 shrink-0 text-yes" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>{t}
        </li>
      ))}
    </ul>
  </section>
);

const asked = ["Do I need an account to knock?", "How long until I get an answer?", "What does the AI do?", "Can I knock again?"];

const Questions = () => (
  <section aria-labelledby="faq" class="mt-24 grid gap-8 sm:mt-32 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
    <div>
      <h2 id="faq" class="text-3xl">Questions</h2>
      <p class="mt-3"><a href="/faq">Read all of them</a></p>
    </div>
    <div class="divide-y border-y">
      {FAQ.filter((f) => asked.includes(f.q)).map((f) => (
        <details class="group">
          <summary class="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium [&::-webkit-details-marker]:hidden">
            {f.q}<span aria-hidden="true" class="text-xl leading-none text-muted-foreground transition-transform duration-(--d-fast) group-open:rotate-45">+</span>
          </summary>
          <p class="max-w-prose pb-5 text-muted-foreground">{f.a}</p>
        </details>
      ))}
    </div>
  </section>
);

const Meta = ({ origin }: { origin: string }) => (
  <>
    <link rel="canonical" href={`${origin}/`} />
    <meta property="og:type" content="website" />
    <meta property="og:title" content={TITLE} />
    <meta property="og:description" content={DESCRIPTION} />
    <meta property="og:url" content={`${origin}/`} />
    <meta name="twitter:card" content="summary" />
  </>
);

export const Home = ({ origin }: { origin: string }) => (
  <Shell title={TITLE} description={DESCRIPTION} head={<Meta origin={origin} />} wide>
    <section class="grid items-center gap-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div>
        <h1 class="text-[clamp(2.5rem,1.6rem+4vw,4.25rem)] leading-[1.02] tracking-[-0.025em]">Every knock gets an answer.</h1>
        <p class="mt-6 max-w-[34rem] text-lg text-muted-foreground sm:text-xl sm:leading-relaxed">
          Posting a job, a beta or a gig? Share one link. People answer your questions there, you reply Yes, Not now or No, and each of them is told.
        </p>
        <div class="mt-8 flex flex-wrap gap-3">
          <a href="/new" class={button({ variant: "default", size: "lg" })}>Make a door</a>
          <a href="/example" class={button({ variant: "outline", size: "lg" })}>See a sample door</a>
        </div>
        <p class="mt-4 text-sm text-muted-foreground">Free while it is being built. No sign-up.</p>
      </div>
      <Hero />
    </section>
    <Demo />
    <Pile />
    <Uses />
    <Senders />
    <Questions />
    <section class="mt-24 mb-8 text-center sm:mt-32">
      <h2 class="text-3xl">Put a door in your next post</h2>
      <p class="mx-auto mt-4 max-w-md text-lg text-muted-foreground">Paste the post, check the questions, copy the link.</p>
      <a href="/new" class={`mt-7 ${button({ variant: "default", size: "lg" })}`}>Make a door</a>
    </section>
  </Shell>
);
