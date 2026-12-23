// Newest first. Add an entry when something a user can see ships. Dates are the day it reached the main branch.
export type Release = { date: string; title: string; points: string[] };

export const CHANGELOG: Release[] = [
  {
    date: "2026-12-23",
    title: "A Yes now connects you",
    points: [
      "Answer Yes and History shows the sender's email, for knocks sent from today. Senders agree to this when they knock.",
      "The sender's status page shows the answer in full: your note, booking link, join link or invite code.",
      "Add a TestFlight, Google Play or Google Groups link to a door, and every Yes on it sends it.",
      "You can choose in Settings to share your email with people you answer Yes. It is off until you turn it on.",
    ],
  },
  {
    date: "2026-12-22",
    title: "New-knock emails, and a page for your doors",
    points: [
      "Get an email within a few minutes when someone knocks and you haven't seen it, at most one an hour. Turn it off in Settings or from the email.",
      "Doors has a page: copy a link or a reply line, see how many knocks are waiting, and close or reopen a door. Knocks already waiting still get their answer.",
      "History lists what you answered, filtered by answer. Each knock is deleted after 90 days.",
      "In the inbox, P passes a knock and O opens its link. A message you started stays with the knock you wrote it for.",
    ],
  },
  {
    date: "2026-11-10",
    title: "A warmer, clearer look",
    points: [
      "New type: an editorial serif for headings and a reading sans for everything else. No more code-style text for door names and dates.",
      "Fit scores, answers and statuses now show as coloured pills, so you can scan the inbox at a glance.",
      "Your knock's status page shows each step as done or waiting, and door pages show the owner's answer rate as a bar.",
    ],
  },
  {
    date: "2026-11-09",
    title: "Pass to a better door",
    points: [
      "Not the right door for a knock? Pass it to another of your doors or any door link, with a one-line note.",
      "The sender gets an email saying who passed them and where. Nothing is shared with the new door until they tap to confirm.",
      "The new receiver sees \"Passed by\" and the receiver's name on the card.",
    ],
  },
  {
    date: "2026-11-09",
    title: "Small delights",
    points: [
      "A bell rings, the tab title shows a count and the header says so when a new knock arrives in an open inbox.",
      "Monday at 08:00 your time, you get one email counting the people you answered that week. The same unsubscribe link turns it off.",
      "Answer several knocks in a row and each one can still be undone for 5 seconds, newest first.",
    ],
  },
  {
    date: "2026-11-09",
    title: "Better-looking emails",
    points: ["Receipts, Yes, No, Not now, expired and digest emails now have a clean layout with a button, and follow your light or dark mode."],
  },
  {
    date: "2026-11-09",
    title: "Template gallery",
    points: [
      "Copy the setup of a public door that answers at least 80% of knocks: its questions and window, never its knocks.",
      "Owners can list a door from Settings. Unlisting, or dropping under 80%, removes it.",
    ],
  },
  {
    date: "2026-11-09",
    title: "Referral post guides",
    points: ["Ten guides on how to answer a referral post on X, one per role, each with a sample DM and a link to the checker."],
  },
  {
    date: "2026-11-09",
    title: "Closing the loop",
    points: [
      "You get an email when a receiver first opens your knock, with its own switch to turn it off.",
      "A Not now now tells you the date you can knock again, and you get one reminder then.",
      "A week after a Yes, both sides are asked whether it happened.",
      "Signing in matches the exact email address, so a +tag address no longer blocks the plain one.",
    ],
  },
  {
    date: "2026-11-08",
    title: "Sign in, digest and trust",
    points: [
      "Sign in with an email link, with sessions you can end on every device.",
      "Receivers get one daily digest, only on days with new knocks.",
      "Kind default messages for No and Not now, and knocks that run out of time close with a note.",
      "Invite-code pools for Yes answers, and a Cal.com or Calendly link on every Yes.",
      "A privacy page, and a way for senders to delete their own knock.",
      "Share cards for your door, your checker score and the moment you answer everyone.",
      "The checker shows your old and new score side by side with a highlighted rewrite.",
      "A sample door and knock for new receivers, and a Talk to Bharath link on every screen.",
    ],
  },
  {
    date: "2026-11-07",
    title: "First release",
    points: [
      "The DM checker: five quick rules and an AI fit score, no account needed.",
      "Doors you make from a post, plus one profile door per person.",
      "The knock form, one knock per sender per door, and a receipt with a status link.",
      "The inbox: best fits first, swipe or keyboard answers, undo, close the rest, and live updates.",
    ],
  },
];
