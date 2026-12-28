import { SignOutButton } from "@clerk/nextjs";
import { Truck } from "lucide-react";

/** Shown instead of the application to signed-in users without access. */
export function AccessNotice({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8">
        <div className="mb-6 inline-flex rounded-md bg-blue-600 p-2">
          <Truck className="h-5 w-5 text-white" />
        </div>
        <h1 className="text-lg font-semibold text-slate-900">{title}</h1>
        <div className="mt-2 space-y-2 text-sm text-slate-600">{children}</div>
        <SignOutButton>
          <button
            type="button"
            className="mt-6 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Abmelden
          </button>
        </SignOutButton>
      </div>
    </main>
  );
}
