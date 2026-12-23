import { describe, expect, it } from "vitest";
import { parseFeed } from "../../src/data/news.ts";
import { rss } from "./fixtures.ts";

const titles = (xml: string) => parseFeed(xml).items.map((item) => item.title);

describe("parseFeed", () => {
  it("reads RSS 2.0, including a single item", () => {
    const xml = `<?xml version="1.0"?><rss version="2.0" xmlns:media="x"><channel><title><![CDATA[World]]></title>
      <item><title>One</title><media:title>Picture</media:title><pubDate>Tue, 22 Dec 2026 10:00:00 GMT</pubDate></item>
      </channel></rss>`;
    expect(parseFeed(xml)).toEqual({ title: "World", items: [{ title: "One", publishedAt: Date.UTC(2026, 11, 22, 10) }] });
  });

  it("reads RSS 1.0, where items sit beside the channel", () => {
    const xml = `<rdf:RDF xmlns:rdf="r" xmlns:dc="d"><channel rdf:about="x"><title>Old</title></channel>
      <item><title>A</title><dc:date>2026-12-22T10:00:00Z</dc:date></item><item><title>B</title></item></rdf:RDF>`;
    expect(parseFeed(xml)).toEqual({
      title: "Old",
      items: [{ title: "A", publishedAt: Date.UTC(2026, 11, 22, 10) }, { title: "B", publishedAt: null }],
    });
  });

  it("reads Atom, preferring the published date", () => {
    const xml = `<feed xmlns="http://www.w3.org/2005/Atom"><title type="text">Atom</title>
      <entry><title type="html">&lt;b&gt;Bold&lt;/b&gt; &amp;amp; brave</title>
        <updated>2026-12-23T00:00:00Z</updated><published>2026-12-22T00:00:00Z</published></entry>
      <entry><title type="xhtml"><div>Some <em>rich</em> text</div></title><updated>soon</updated></entry></feed>`;
    expect(parseFeed(xml)).toEqual({
      title: "Atom",
      items: [{ title: "Bold & brave", publishedAt: Date.UTC(2026, 11, 22) }, { title: "Some rich text", publishedAt: null }],
    });
  });

  it("tidies titles", () => {
    expect(titles(rss(
      "  Fish &amp; chips\n   &#8217;n&#x2019; &nbsp;more ",
      "<![CDATA[<i>It&rsquo;s</i> here<br/>now]]>",
      "1 &lt; 2 &gt; 0",
      "H<![CDATA[<sub>2</sub>]]>O &unknown; &#99999999;",
      "2024",
    ))).toEqual(["Fish & chips ’n’ more", "It’s here now", "1 < 2 > 0", "H2O &unknown; &#99999999;", "2024"]);
  });

  it("skips untitled items and caps at 20", () => {
    const got = titles(rss("", ...Array.from({ length: 30 }, (_, i) => `n${i}`)));
    expect(got).toHaveLength(20);
    expect(got[0]).toBe("n0");
    expect(parseFeed(rss()).items).toEqual([]);
  });

  it("never expands entities declared in a DTD", () => {
    expect(titles(`<!DOCTYPE rss [<!ENTITY a "boom">]>${rss("&a;")}`)).toEqual(["&a;"]);
    // The parser refuses external entities outright.
    expect(() => parseFeed(`<!DOCTYPE rss [<!ENTITY x SYSTEM "file:///etc/passwd">]>${rss("&x;")}`)).toThrow("not an RSS");
  });

  it("rejects what is not a feed", () => {
    for (const xml of ["", "plain words", "<html><title>Page</title></html>", '{"a":1}', "<rss"]) {
      expect(() => parseFeed(xml)).toThrow("That address is not an RSS or Atom feed");
    }
  });
});
