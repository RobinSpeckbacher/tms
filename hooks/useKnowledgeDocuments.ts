import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { KnowledgeDocument } from "@/lib/ai/knowledge";

const API = "/api/ai/documents";
const queryKey = ["knowledge_documents"];

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = (await response.json().catch(() => null)) as
    | (T & { error?: string })
    | null;
  if (!response.ok || body === null)
    throw new Error(body?.error ?? "Der Server ist nicht erreichbar.");
  return body;
}

export function useKnowledgeDocuments() {
  return useQuery({
    queryKey,
    queryFn: async () =>
      (await request<{ documents: KnowledgeDocument[] }>(API)).documents,
  });
}

export function useUploadKnowledgeDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ file, type }: { file: File; type: string }) => {
      const body = new FormData();
      body.set("file", file);
      body.set("type", type);
      return request<{ chunkCount: number }>(API, { method: "POST", body });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });
}

export function useDeleteKnowledgeDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      request(`${API}?id=${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
  });
}
