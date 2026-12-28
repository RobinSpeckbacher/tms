import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSupabase } from "./useSupabase";

/* ── Types ─────────────────────────────────────────────────────────── */
export interface Relation {
  id: string;
  nummer: string;
  name: string;
  farbe: string;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface RelationInput {
  nummer: string;
  name: string;
  farbe?: string | null;
}

/* ── Fetch all relationen ─────────────────────────────────────────── */
export function useRelationen() {
  const getSupabase = useSupabase();

  return useQuery<Relation[]>({
    queryKey: ["relationen"],
    queryFn: async () => {
      const supabase = await getSupabase();
      const { data, error } = (await supabase
        .from("relationen")
        .select("*")
        .is("deleted_at", null)
        .order("nummer", { ascending: true })) as {
        data: Relation[] | null;
        error: unknown;
      };

      if (error != null) throw error;
      return data ?? [];
    },
  });
}

/* ── Create ────────────────────────────────────────────────────────── */
export function useCreateRelation() {
  const getSupabase = useSupabase();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: RelationInput) => {
      const supabase = await getSupabase();
      const { data, error } = (await supabase
        .from("relationen")
        .insert(input)
        .select()
        .single()) as {
        data: Relation | null;
        error: unknown;
      };

      if (error != null) throw error;
      if (!data) throw new Error("Relation konnte nicht erstellt werden");
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["relationen"] });
    },
  });
}
