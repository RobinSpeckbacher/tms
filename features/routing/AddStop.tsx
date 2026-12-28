import { MapPin } from "lucide-react";
import { inputClass, textButtonClass } from "@/features/admin/adminShared";
import {
  STOP_TYPE_LABELS,
  type Coord,
  type GeocodeHit,
  type StopType,
} from "@/lib/routing/types";
import { cn } from "@/utils/cn";
import { AddressField } from "./AddressField";

export function AddStop({
  type,
  onTypeChange,
  near,
  onAdd,
  isPicking,
  onTogglePicking,
}: {
  type: StopType;
  onTypeChange: (type: StopType) => void;
  near: Coord | null;
  onAdd: (hit: GeocodeHit) => void;
  isPicking: boolean;
  onTogglePicking: () => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2">
        <select
          aria-label="Art des neuen Stopps"
          value={type}
          onChange={(e) => onTypeChange(e.target.value as StopType)}
          className={cn(inputClass, "w-32 shrink-0 px-2")}
        >
          {Object.entries(STOP_TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <AddressField
          label="Adresse"
          placeholder="Adresse oder Ort"
          near={near}
          onSelect={onAdd}
        />
      </div>
      <button
        type="button"
        onClick={onTogglePicking}
        aria-pressed={isPicking}
        className={cn(textButtonClass, "inline-flex items-center gap-1.5")}
      >
        <MapPin className="h-4 w-4" />
        {isPicking ? "Setzen abbrechen" : "Stopp auf der Karte setzen"}
      </button>
    </div>
  );
}
