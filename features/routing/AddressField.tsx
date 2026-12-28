import { useId, useState } from "react";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { Loader2, X } from "lucide-react";
import { useDebounced } from "@/hooks/useDebounced";
import type { Coord, GeocodeHit } from "@/lib/routing/types";
import { searchAddress } from "@/services/geocodingService";
import { fetchSuggestions } from "@/services/roadsideService";
import { cn } from "@/utils/cn";

const NO_HITS: GeocodeHit[] = [];

/** Address input that suggests places while typing. */
export function AddressField({
  label,
  value = "",
  placeholder,
  near,
  onSelect,
  onClear,
  autoFocus,
}: {
  label: string;
  value?: string;
  placeholder: string;
  /** Places close to this come first. */
  near: Coord | null;
  onSelect: (hit: GeocodeHit) => void;
  onClear?: () => void;
  autoFocus?: boolean;
}) {
  const listId = useId();
  /** null while the field is not being edited */
  const [text, setText] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const typed = (text ?? "").trim();
  const query = useDebounced(typed, 250);
  const suggestions = useQuery({
    queryKey: ["suggest", query, near?.lat.toFixed(1), near?.lon.toFixed(1)],
    queryFn: ({ signal }) => fetchSuggestions(query, near, signal),
    enabled: typed !== "" && query.length >= 2,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    retry: false,
  });
  // The slower search is asked on Enter if there are no suggestions.
  const search = useMutation({ mutationFn: searchAddress });

  const isCurrent = query === typed && !suggestions.isPlaceholderData;
  const found = search.data ?? (typed.length >= 2 ? suggestions.data : undefined);
  const hits = found ?? NO_HITS;
  const isOpen = text !== null && typed !== "";
  const isEmpty =
    search.data?.length === 0 ||
    (isCurrent && suggestions.data?.length === 0 && !search.isPending);

  const choose = (hit: GeocodeHit) => {
    onSelect(hit);
    setText(null);
    search.reset();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") setText(null);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      if (hits.length > 0) setActive((active + step + hits.length) % hits.length);
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (typed === "") return;
      if (hits.length > 0 && (isCurrent || search.data !== undefined))
        choose(hits[Math.min(active, hits.length - 1)]);
      else search.mutate(typed);
    }
  };

  return (
    <div className="relative min-w-0 flex-1">
      <input
        role="combobox"
        aria-label={label}
        aria-expanded={isOpen && hits.length > 0}
        aria-controls={listId}
        aria-activedescendant={
          isOpen && hits.length > 0 ? `${listId}-${active}` : undefined
        }
        aria-autocomplete="list"
        autoComplete="off"
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={text ?? value}
        title={text === null ? value : undefined}
        maxLength={200}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setText(e.target.value);
          setActive(0);
          search.reset();
        }}
        onBlur={() => setText(null)}
        onKeyDown={handleKeyDown}
        className="w-full rounded-md border border-slate-300 bg-white py-2 pl-3 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
      />
      {isOpen && (suggestions.isFetching || search.isPending) ? (
        <Loader2 className="absolute right-2.5 top-2.5 h-4 w-4 animate-spin text-slate-400" />
      ) : (
        value !== "" &&
        text === null &&
        onClear !== undefined && (
          <button
            type="button"
            onClick={onClear}
            aria-label={`${label} leeren`}
            className="absolute right-1.5 top-1.5 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        )
      )}
      <ul
        id={listId}
        role="listbox"
        aria-label={`Vorschläge für ${label}`}
        className={cn(
          "absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg",
          (!isOpen || hits.length === 0) && "hidden",
        )}
      >
        {hits.map((hit, i) => {
          const [place, ...rest] = hit.label.split(", ");
          return (
            <li
              key={`${hit.coord.lon},${hit.coord.lat}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // Before the input loses the focus.
              onMouseDown={(e) => {
                e.preventDefault();
                choose(hit);
              }}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "cursor-pointer px-3 py-1.5",
                i === active && "bg-blue-50",
              )}
            >
              <span className="block truncate text-sm font-medium text-slate-900">
                {place}
              </span>
              <span className="block truncate text-xs text-slate-500">
                {rest.join(", ")}
              </span>
            </li>
          );
        })}
      </ul>
      {isOpen && (
        <p role="status" className="text-xs text-red-700">
          {search.isError
            ? "Adresssuche nicht erreichbar. Setze den Punkt auf der Karte."
            : isEmpty
              ? "Nichts gefunden. Prüfe die Schreibweise."
              : suggestions.isError && search.data === undefined && !search.isPending
                ? "Keine Vorschläge verfügbar. Mit Enter suchen."
                : ""}
        </p>
      )}
    </div>
  );
}
