"use client";

import { useRef, useState } from "react";
import { Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "react-toastify";
import {
  useDeleteKnowledgeDocument,
  useKnowledgeDocuments,
  useUploadKnowledgeDocument,
} from "@/hooks/useKnowledgeDocuments";
import { useDepartment } from "@/components/providers/DepartmentProvider";
import {
  KNOWLEDGE_TYPES,
  MAX_KNOWLEDGE_FILE_BYTES,
} from "@/lib/ai/knowledge";
import { canWriteSomewhere } from "@/lib/permissions";

export function KnowledgeView() {
  const canEdit = canWriteSomewhere(useDepartment().access);
  const { data: documents, error, isLoading } = useKnowledgeDocuments();
  const upload = useUploadKnowledgeDocument();
  const remove = useDeleteKnowledgeDocument();
  const [type, setType] = useState<string>("GENERAL");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadFiles = async (files: File[]) => {
    if (upload.isPending) return;
    for (const file of files) {
      if (file.size > MAX_KNOWLEDGE_FILE_BYTES) {
        toast.error(`${file.name} ist größer als 4 MB.`);
        continue;
      }
      try {
        await upload.mutateAsync({ file, type });
        toast.success(`${file.name} ist jetzt durchsuchbar.`);
      } catch (cause) {
        toast.error(`${file.name}: ${(cause as Error).message}`);
      }
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">Wissensdatenbank</h1>
        <p className="mt-1 text-sm text-slate-600">
          Diese Dokumente nutzt der KI-Assistent, um Fragen zu beantworten.
        </p>
      </header>

      <section
        hidden={!canEdit}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          void uploadFiles([...event.dataTransfer.files]);
        }}
        className="flex flex-wrap items-end gap-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6"
      >
        <label className="text-sm text-slate-700">
          <span className="mb-1 block font-medium">Thema</span>
          <select
            value={type}
            onChange={(event) => setType(event.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2"
          >
            {KNOWLEDGE_TYPES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          hidden
          accept=".pdf,.txt,.md,.csv,.json,.xml"
          onChange={(event) => {
            void uploadFiles([...(event.target.files ?? [])]);
            event.target.value = "";
          }}
        />
        <button
          type="button"
          disabled={upload.isPending}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {upload.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Upload className="h-4 w-4" />
          )}
          {upload.isPending ? "Wird verarbeitet…" : "Dateien auswählen"}
        </button>
        <p className="text-xs text-slate-500">
          Oder hierher ziehen. PDF, TXT, MD, CSV, JSON oder XML bis 4 MB.
        </p>
      </section>

      <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        {isLoading ? (
          <p className="p-5 text-sm text-slate-500">Wird geladen…</p>
        ) : error !== null ? (
          <p role="alert" className="p-5 text-sm text-red-600">
            Die Dokumente konnten nicht geladen werden: {error.message}
          </p>
        ) : documents === undefined || documents.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">Noch keine Dokumente.</p>
        ) : (
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-5 py-3 font-medium">Titel</th>
                <th className="px-5 py-3 font-medium">Thema</th>
                <th className="px-5 py-3 font-medium">Abschnitte</th>
                <th className="px-5 py-3 font-medium">Hochgeladen</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {documents.map((doc) => (
                <tr key={doc.id}>
                  <td className="px-5 py-3 font-medium text-slate-900">
                    {doc.title}
                    {doc.isStandard && (
                      <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-normal text-slate-600">
                        Standard
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-slate-600">
                    {KNOWLEDGE_TYPES.find((t) => t.value === doc.type)?.label ??
                      doc.type}
                  </td>
                  <td className="px-5 py-3 text-slate-600">{doc.chunkCount}</td>
                  <td className="px-5 py-3 text-slate-600">
                    {new Date(doc.createdAt).toLocaleDateString("de-AT")}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      aria-label={`${doc.title} löschen`}
                      disabled={remove.isPending}
                      hidden={!canEdit || doc.isStandard}
                      onClick={() => {
                        if (!window.confirm(`„${doc.title}“ löschen?`)) return;
                        remove.mutate(doc.id, {
                          onError: (cause) => toast.error(cause.message),
                        });
                      }}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
