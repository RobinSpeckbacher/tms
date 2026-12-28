export const KNOWLEDGE_TYPES = [
  { value: "ADR", label: "Gefahrgut / ADR" },
  { value: "ZOLL", label: "Zoll" },
  { value: "GENERAL", label: "Allgemein" },
] as const;

export const MAX_KNOWLEDGE_FILE_BYTES = 4 * 1024 * 1024;

export interface KnowledgeDocument {
  id: string;
  title: string;
  type: string;
  createdAt: string;
  fileName: string | null;
  chunkCount: number;
  /** Comes with the app: the same for all tenants, cannot be deleted. */
  isStandard: boolean;
}
