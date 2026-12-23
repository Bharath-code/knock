import { Cta, H, Layout, P, type Extra } from "./Layout";

export const Yes = ({ who, note, code, url, join, contact, ...l }: { who: string; note: string | null; code?: string | null; url: string | null; join?: boolean; contact?: string | null } & Extra) => (
  <Layout preview={`${who} said yes to your knock.`} {...l}>
    <H>{who} said yes to your knock.</H>
    {note && <P>{note}</P>}
    {code && <P>Your invite code: <strong>{code}</strong></P>}
    {url && (
      <>
        <P>{join ? "Join here:" : "Pick a time that works:"}</P>
        <Cta href={url}>{join ? "Join" : "Pick a time"}</Cta>
      </>
    )}
    {contact && <P>{contact}</P>}
  </Layout>
);
