import Modal from "@mui/joy/Modal";
import ModalDialog from "@mui/joy/ModalDialog";
import { primaryButtonClass, textButtonClass } from "@/features/admin/adminShared";
import type { Stop } from "@/lib/routing/types";
import { formatDecimal, formatMinutes } from "@/utils/formatters";

interface Summary {
  km: number;
  minutes: number;
  lateMinutes: number;
}

export interface OrderProposal {
  stops: Stop[];
  before: Summary;
  after: Summary;
}

export function OptimizeDialog({
  proposal,
  onClose,
  onApply,
}: {
  proposal: OrderProposal | null;
  onClose: () => void;
  onApply: (stops: Stop[]) => void;
}) {
  if (proposal === null) return null;
  const { before, after, stops } = proposal;
  const rows = [
    ["Strecke", `${formatDecimal(before.km, 1)} km`, `${formatDecimal(after.km, 1)} km`],
    ["Fahrzeit", formatMinutes(before.minutes), formatMinutes(after.minutes)],
    ["Verspätung", formatMinutes(before.lateMinutes), formatMinutes(after.lateMinutes)],
  ];
  return (
    <Modal open onClose={onClose}>
      <ModalDialog aria-labelledby="optimize-title" sx={{ width: 460, maxWidth: "95vw" }}>
        <h2 id="optimize-title" className="text-lg font-semibold text-slate-900">
          Bessere Reihenfolge gefunden
        </h2>
        <table className="w-full text-sm tabular-nums text-slate-700">
          <thead>
            <tr className="text-xs text-slate-500">
              <th />
              <th className="py-1 text-right font-medium">Bisher</th>
              <th className="py-1 text-right font-medium">Neu</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, old, next]) => (
              <tr key={label} className="border-t border-slate-200">
                <th className="py-1.5 text-left font-normal">{label}</th>
                <td className="text-right">{old}</td>
                <td className="text-right font-semibold text-slate-900">{next}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ol className="max-h-60 list-decimal space-y-1 overflow-y-auto pl-5 text-sm text-slate-700">
          {stops.map((stop) => (
            <li key={stop.id}>{stop.address}</li>
          ))}
        </ol>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={textButtonClass}>
            Verwerfen
          </button>
          <button
            type="button"
            onClick={() => onApply(stops)}
            className={primaryButtonClass}
          >
            Übernehmen
          </button>
        </div>
      </ModalDialog>
    </Modal>
  );
}
