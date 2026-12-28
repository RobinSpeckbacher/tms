/** Panel on the left, map on the right; below 1000 px the panel is on top. */
export function PlannerLayout({
  header,
  footer,
  map,
  children,
}: {
  header: React.ReactNode;
  footer?: React.ReactNode;
  map: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="-m-6 flex flex-1 flex-col min-[1000px]:min-h-0 min-[1000px]:flex-row">
      <div className="flex shrink-0 flex-col border-slate-200 bg-white max-[999px]:border-b min-[1000px]:min-h-0 min-[1000px]:w-[380px] min-[1000px]:border-r">
        <div className="shrink-0 border-b border-slate-200 p-4">{header}</div>
        <div className="flex-1 min-[1000px]:min-h-0 min-[1000px]:overflow-y-auto">
          {children}
        </div>
        {footer !== undefined && (
          <div className="shrink-0 border-t border-slate-200 bg-white px-4 py-3">
            {footer}
          </div>
        )}
      </div>
      {map}
    </div>
  );
}
