import { useState } from "react";
import { MapPin, Search } from "lucide-react";
import {
  inputClass,
  primaryButtonClass,
  textButtonClass,
} from "@/features/admin/adminShared";
import {
  STOP_TYPE_LABELS,
  type GeocodeHit,
  type StopType,
} from "@/lib/routing/types";
import { searchAddress } from "@/services/geocodingService";
import { cn } from "@/utils/cn";
import { HitList } from "./StopItem";

interface AddStopProps {
  type: StopType;
  onTypeChange: (type: StopType) => void;
  onAdd: (hit: GeocodeHit) => void;
  isPicking: boolean;
  onTogglePicking: () => void;
}

export function AddStop({
  type,
  onTypeChange,
  onAdd,
  isPicking,
  onTogglePicking,
}: AddStopProps) {
  const [query, setQuery] = useState("");
  const [state, setState] = useState<
    "idle" | "loading" | "failed" | GeocodeHit[]
  >("idle");

  // Only on Enter or click: the public server does not allow autocompletion.
  const handleSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    if (query.trim() === "") return;
    setState("loading");
    try {
      setState(await searchAddress(query));
    } catch {
      setState("failed");
    }
  };

  return (
    <div className="space-y-2">
      <form onSubmit={(e) => void handleSearch(e)} className="flex gap-2">
        <select
          aria-label="Art des neuen Stopps"
          value={type}
          onChange={(e) => onTypeChange(e.target.value as StopType)}
          className={cn(inputClass, "w-28 shrink-0 px-2")}
        >
          {Object.entries(STOP_TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <input
          aria-label="Adresse"
          placeholder="Adresse oder Ort"
          value={query}
          maxLength={200}
          onChange={(e) => setQuery(e.target.value)}
          className={inputClass}
        />
        <button
          aria-label="Adresse suchen"
          disabled={state === "loading" || query.trim() === ""}
          className={cn(primaryButtonClass, "px-2.5")}
        >
          <Search className="h-4 w-4" />
        </button>
      </form>
      <button
        type="button"
        onClick={onTogglePicking}
        aria-pressed={isPicking}
        className={cn(textButtonClass, "inline-flex items-center gap-1.5")}
      >
        <MapPin className="h-4 w-4" />
        {isPicking ? "Setzen abbrechen" : "Stopp auf der Karte setzen"}
      </button>
      <div aria-live="polite">
        {state === "loading" && (
          <p className="text-xs text-slate-500">Adresse wird gesucht…</p>
        )}
        {state === "failed" && (
          <p className="text-xs text-red-700">
            Adresssuche nicht erreichbar. Versuche es erneut oder setze den
            Stopp auf der Karte.
          </p>
        )}
        {Array.isArray(state) &&
          (state.length === 0 ? (
            <p className="text-xs text-red-700">
              Adresse nicht gefunden. Prüfe die Schreibweise, suche nur nach dem
              Ort oder setze den Stopp auf der Karte.
            </p>
          ) : (
            <HitList
              hits={state}
              onSelect={(hit) => {
                onAdd(hit);
                setQuery("");
                setState("idle");
              }}
            />
          ))}
      </div>
    </div>
  );
}
