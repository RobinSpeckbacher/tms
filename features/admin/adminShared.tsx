import { toast } from "react-toastify";
import { isForbiddenError } from "@/lib/permissions";

/** Shows why a change failed. Missing permission is reported centrally. */
export function showError(message: string) {
  return (error: unknown) => {
    if (isForbiddenError(error)) return;
    console.error(message, error);
    toast.error(message);
  };
}

export function LoadState({ isLoading }: { isLoading: boolean }) {
  return isLoading ? (
    <p className="p-5 text-sm text-slate-500">Wird geladen…</p>
  ) : (
    <p role="alert" className="p-5 text-sm text-red-600">
      Die Daten konnten nicht geladen werden. Bitte lade die Seite neu.
    </p>
  );
}

export const panelClass = "rounded-xl border border-slate-200 bg-white";
export const primaryButtonClass =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md bg-blue-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50";
export const inputClass =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600";
export const textButtonClass =
  "rounded-md px-2 py-1 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50";
