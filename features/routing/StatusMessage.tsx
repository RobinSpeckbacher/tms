import { cn } from "@/utils/cn";

const tones = {
  info: "border-slate-200 bg-slate-50 text-slate-700",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  error: "border-red-200 bg-red-50 text-red-800",
};

/** Says what is going on and what the user can do about it. */
export function StatusMessage({
  tone,
  title,
  action,
  children,
}: {
  tone: keyof typeof tones;
  title: string;
  action?: { label: string; onClick: () => void };
  children?: React.ReactNode;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("rounded-md border px-3 py-2.5 text-sm", tones[tone])}
    >
      <p className="font-medium">{title}</p>
      {children && <div className="mt-0.5">{children}</div>}
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="mt-1.5 font-medium underline underline-offset-2"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
