import { useEffect, useState } from "react";
import type { Place, Settings } from "@display-hub/core";
import { MapPin, Search } from "lucide-react";
import { messageOf, useHub } from "@/app/hub";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";

type Results = { state: "idle" | "searching" } | { state: "done"; places: Place[] } | { state: "error"; message: string };

/** The chosen place, and a search that runs shortly after typing stops. */
export function LocationSearch({ location, onChoose }:
  { location: Settings["location"]; onChoose: (location: Settings["location"]) => void }) {
  const { api } = useHub();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Results>({ state: "idle" });

  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) {
      setResults({ state: "idle" });
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      setResults({ state: "searching" });
      api.searchPlaces(text).then(
        (places) => { if (live) setResults({ state: "done", places }); },
        (error: unknown) => { if (live) setResults({ state: "error", message: messageOf(error) }); },
      );
    }, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [api, query]);

  const choose = (place: Place) => {
    onChoose({ name: place.name, lat: place.lat, lon: place.lon });
    setQuery("");
  };

  return (
    <div className="flex w-full max-w-md flex-col gap-3">
      <div className="flex min-h-9 items-center gap-2">
        <MapPin aria-hidden className={location ? "size-5 text-primary" : "size-5 text-muted-foreground"} />
        {location ? (
          <>
            <span className="font-display text-2xl leading-none font-semibold">{location.name}</span>
            <Button variant="ghost" size="sm" className="ml-auto" onClick={() => onChoose(null)}>Clear</Button>
          </>
        ) : <span className="text-sm text-muted-foreground">No place chosen, so weather stays empty.</span>}
      </div>
      <div className="relative">
        <Search aria-hidden className="absolute top-2.5 left-3 size-4 text-muted-foreground" />
        <Input
          type="search"
          aria-label="Search for a town or city"
          placeholder="Search for a town or city"
          className="pl-9"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div aria-live="polite">
        {results.state === "searching" && <p className="text-sm text-muted-foreground">Searching</p>}
        {results.state === "error" && <p className="text-sm text-destructive">{results.message}</p>}
        {results.state === "done" && results.places.length === 0 && (
          <p className="text-sm text-muted-foreground">No place by that name. Try a nearby larger town.</p>
        )}
        {results.state === "done" && results.places.length > 0 && (
          <ul className="divide-y rounded-md border bg-popover">
            {results.places.map((place) => (
              <li key={`${place.lat},${place.lon}`}>
                <button
                  type="button"
                  onClick={() => choose(place)}
                  className="flex w-full flex-col px-3 py-2 text-left outline-none hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <span className="font-medium">{place.name}</span>
                  <span className="text-sm text-muted-foreground">{place.region}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
