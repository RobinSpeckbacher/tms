"use client";

import { useState } from "react";
import { cn } from "@/utils/cn";
import { AppSidebar } from "./AppSidebar";
import { AppHeader } from "./AppHeader";
import { ChatPanel } from "@/components/ai/ChatPanel";

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);

  const closeSidebar = () => setIsSidebarOpen(false);
  const toggleSidebar = () => setIsSidebarOpen((prev) => !prev);
  const toggleChat = () => setIsChatOpen((prev) => !prev);

  return (
    <div className="flex h-screen overflow-hidden bg-white">
      {/* Mobile backdrop */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/40 lg:hidden"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <div
        className={cn(
          "fixed inset-y-0 left-0 z-30 transition-transform duration-300 ease-in-out",
          "lg:relative lg:translate-x-0 lg:z-auto",
          isSidebarOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <AppSidebar onNavigate={closeSidebar} />
      </div>

      {/* Main area */}
      <div className="flex flex-col flex-1 overflow-hidden min-w-0">
        <AppHeader onMenuToggle={toggleSidebar} />
        <main className="flex-1 overflow-y-auto p-6 flex flex-col">
          {children}
        </main>
      </div>

      <button
        type="button"
        onClick={toggleChat}
        aria-label={
          isChatOpen
            ? "KI-Assistent schließen"
            : "KI-Assistent öffnen"
        }
        className="fixed bottom-5 right-5 z-40 flex h-16 w-16 items-center justify-center rounded-full border border-blue-200 bg-blue-600 text-white shadow-lg shadow-blue-500/30 transition hover:scale-105 hover:bg-blue-700 active:scale-95"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="h-7 w-7"
          aria-hidden="true"
        >
          <path
            d="M7 17.5V7.8A2.8 2.8 0 0 1 9.8 5h8.4A2.8 2.8 0 0 1 21 7.8v5.4A2.8 2.8 0 0 1 18.2 16H11l-4 4v-2.5Zm3.2-5.3h7.6m-7.6-2.8h7.6"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      <ChatPanel
        isOpen={isChatOpen}
        onClose={() => setIsChatOpen(false)}
      />
    </div>
  );
}
