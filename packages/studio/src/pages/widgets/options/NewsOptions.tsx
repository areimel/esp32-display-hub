import { useHub } from "@/app/hub";
import { Input } from "@/ui/input";
import { Button } from "@/ui/button";
import { Segmented } from "@/components/Segmented";
import { Field } from "./Field";
import type { OptionsProps } from "./types";

const FEEDS = [
  { name: "BBC World", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
  { name: "NPR News", url: "https://feeds.npr.org/1001/rss.xml" },
  { name: "New York Times", url: "https://rss.nytimes.com/services/xml/rss/nyt/World.xml" },
  { name: "Hacker News", url: "https://hnrss.org/frontpage" },
];
const COUNTS = ["1", "2", "3", "4", "5", "6", "7", "8"].map((value) => ({ value, label: value }));

export function NewsOptions({ widget, onChange, problems }: OptionsProps<"news">) {
  const { state } = useHub();
  const waiting = !problems.feedUrl && !state.data.news[widget.feedUrl];
  return (
    <>
      <Field label="Feed address" problem={problems.feedUrl}>
        {(ids) => (
          <Input {...ids} type="url" inputMode="url" spellCheck={false} value={widget.feedUrl}
            onChange={(e) => onChange({ ...widget, feedUrl: e.target.value })} />
        )}
      </Field>
      {waiting && <p className="text-sm text-muted-foreground">Headlines from this feed appear after you save.</p>}
      <div role="group" aria-label="Ready-made feeds" className="flex flex-wrap gap-1.5">
        {FEEDS.map((feed) => (
          <Button key={feed.url} type="button" size="xs" variant={widget.feedUrl === feed.url ? "default" : "outline"}
            aria-pressed={widget.feedUrl === feed.url} onClick={() => onChange({ ...widget, feedUrl: feed.url })}>
            {feed.name}
          </Button>
        ))}
      </div>
      <div className="space-y-1.5">
        <p className="text-sm font-medium">Headlines, at most</p>
        <Segmented label="Number of headlines" value={String(widget.count)} choices={COUNTS}
          onChange={(count) => onChange({ ...widget, count: Number(count) })} />
      </div>
    </>
  );
}
