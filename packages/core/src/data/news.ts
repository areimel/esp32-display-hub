import { XMLParser } from "fast-xml-parser";
import type { NewsFeed } from "./types.ts";

export type ParsedFeed = Pick<NewsFeed, "title" | "items">;

const MAX_ITEMS = 20;
const MAX_TITLE = 2_000; // before clean-up: feeds are untrusted and the patterns below must stay cheap
const NOT_A_FEED = "That address is not an RSS or Atom feed";

const parser = new XMLParser({
  ignoreAttributes: true,
  parseTagValue: false,
  // Feeds are untrusted: no DTD entities are expanded. Titles are decoded below instead.
  processEntities: false,
  // Titles stay raw, so CDATA and inline markup arrive in reading order.
  stopNodes: ["*.title"],
  isArray: (name) => name === "item" || name === "entry",
});

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", middot: "·", bull: "•",
  pound: "£", euro: "€", cent: "¢", deg: "°", copy: "©", reg: "®", trade: "™", times: "×",
  eacute: "é", egrave: "è", agrave: "à", aacute: "á", ccedil: "ç", uuml: "ü", ouml: "ö", auml: "ä", ntilde: "ñ",
};

function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, ref: string) => {
    if (ref[0] !== "#") return NAMED[ref] ?? whole;
    const code = ref[1]?.toLowerCase() === "x" ? parseInt(ref.slice(2), 16) : Number(ref.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

function cleanTitle(raw: unknown): string {
  if (typeof raw !== "string") return "";
  // Splitting on CDATA puts its contents at odd indexes; only the rest is XML-escaped.
  const xml = raw.slice(0, MAX_TITLE).split(/<!\[CDATA\[([\s\S]*?)\]\]>/).map((part, i) => (i % 2 ? part : decode(part))).join("");
  const plain = xml
    .replace(/<\/?(br|p|div|li)\b[^<>]*>/gi, " ")
    .replace(/<\/?[a-z!][^<>]*>/gi, "");
  return decode(plain).replace(/\s+/g, " ").trim();
}

type Node = Record<string, unknown>;
const node = (value: unknown): Node => (typeof value === "object" && value !== null ? (value as Node) : {});

function timeOf(item: Node): number | null {
  for (const key of ["pubDate", "published", "dc:date", "updated"]) {
    const value = item[key];
    const time = typeof value === "string" ? Date.parse(value) : NaN;
    if (!Number.isNaN(time)) return time;
  }
  return null;
}

export function parseFeed(xml: string): ParsedFeed {
  let doc: Node;
  try {
    doc = node(parser.parse(xml));
  } catch {
    throw new Error(NOT_A_FEED);
  }
  const rss = node(doc.rss).channel;
  const rdf = doc["rdf:RDF"];
  const atom = doc.feed;
  if (rss === undefined && rdf === undefined && atom === undefined) throw new Error(NOT_A_FEED);

  // RSS 1.0 puts items beside the channel, not inside it.
  const head = node(rss ?? (rdf !== undefined ? node(rdf).channel : atom));
  const list = atom !== undefined ? node(atom).entry : node(rdf ?? rss).item;
  const items = (Array.isArray(list) ? list : [])
    .map((entry) => ({ title: cleanTitle(node(entry).title), publishedAt: timeOf(node(entry)) }))
    .filter((item) => item.title)
    .slice(0, MAX_ITEMS);
  return { title: cleanTitle(head.title), items };
}
