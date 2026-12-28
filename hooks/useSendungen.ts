import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSupabase } from "./useSupabase";
import { useDepartment } from "@/components/providers/DepartmentProvider";

/* ── Types ─────────────────────────────────────────────────────────── */
export interface SendungRow {
  id: string;
  department_id: string;
  referenz: string;
  kunde_id: string | null;
  kunde?: { id: string; name: string; kundennummer: string; adresse: string; plz: string; ort: string; land: string } | null;
  lade_plz: string | null;
  lade_ort: string;
  lade_adresse: string | null;
  lade_land: string | null;
  entlade_plz: string | null;
  entlade_ort: string;
  entlade_adresse: string | null;
  entlade_land: string | null;
  ladedatum: string;
  ladezeit: string | null;
  entladedatum: string;
  entladezeit: string | null;
  gewicht: number | null;
  packungseinheit: string | null;
  anzahl: number | null;
  lademeter: number | null;
  verkaufspreis: number | null;
  vorlage_id: string | null;
  status: string;
  cmr_path: string | null;
  cmr_file_name: string | null;
  cmr_uploaded_at: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SendungInput {
  referenz: string;
  vorlage_id?: string | null;
  kunde_id?: string | null;
  lade_plz?: string | null;
  lade_ort: string;
  lade_adresse?: string | null;
  lade_land?: string | null;
  entlade_plz?: string | null;
  entlade_ort: string;
  entlade_adresse?: string | null;
  entlade_land?: string | null;
  ladedatum: string;
  ladezeit?: string | null;
  entladedatum: string;
  entladezeit?: string | null;
  gewicht?: number | null;
  packungseinheit?: string | null;
  anzahl?: number | null;
  lademeter?: number | null;
  verkaufspreis?: number | null;
  status?: string;
}

/* ── Fetch all sendungen ──────────────────────────────────────────── */
export function useSendungen() {
  const getSupabase = useSupabase();
  const { departmentIds } = useDepartment();

  return useQuery<SendungRow[]>({
    queryKey: ["sendungen", departmentIds],
    queryFn: async () => {
      const supabase = await getSupabase();
      const result = (await supabase
        .from("sendungen")
        .select("*, kunde:unternehmen!kunde_id(id, name, kundennummer, adresse, plz, ort, land)")
        .in("department_id", departmentIds)
        .is("deleted_at", null)
        .order("ladedatum", { ascending: true })
        .order("ladezeit", { ascending: true, nullsFirst: false })) as {
        data: SendungRow[] | null;
        error: unknown;
      };

      const { data, error } = result;

      if (error != null) throw error;
      return data ?? [];
    },
  });
}

/* ── Create ────────────────────────────────────────────────────────── */
export function useCreateSendung() {
  const getSupabase = useSupabase();
  const { getTargetDepartment } = useDepartment();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: SendungInput) => {
      const supabase = await getSupabase();
      const result = (await supabase
        .from("sendungen")
        .insert({ ...input, department_id: getTargetDepartment() })
        .select()
        .single()) as {
        data: SendungRow | null;
        error: unknown;
      };

      const { data, error } = result;

      if (error != null) throw error;
      if (data == null) throw new Error("Sendung konnte nicht erstellt werden");
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["sendungen"] });
    },
  });
}

/* ── Update ────────────────────────────────────────────────────────── */
export function useUpdateSendung() {
  const getSupabase = useSupabase();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...input }: Partial<SendungInput> & { id: string }) => {
      const supabase = await getSupabase();
      const result = (await supabase
        .from("sendungen")
        .update(input)
        .eq("id", id)
        .select("*, kunde:unternehmen!kunde_id(id, name, kundennummer, adresse, plz, ort, land)")
        .single()) as {
        data: SendungRow | null;
        error: unknown;
      };

      const { data, error } = result;

      if (error != null) throw error;
      if (data == null) throw new Error("Sendung konnte nicht aktualisiert werden");
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["sendungen"] });
    },
  });
}

/* ── Soft delete ───────────────────────────────────────────────────── */
export function useDeleteSendung() {
  const getSupabase = useSupabase();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const supabase = await getSupabase();
      const { error } = await supabase
        .from("sendungen")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", id);

      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["sendungen"] });
    },
  });
}

/* ── Cancel (status → storniert, stays visible in Sendungen) ────────── */
export function useCancelSendung() {
  const getSupabase = useSupabase();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const supabase = await getSupabase();
      const { error } = await supabase
        .from("sendungen")
        .update({ status: "storniert" })
        .eq("id", id);

      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["sendungen"] });
    },
  });
}

/* ── Bulk cancel (status → storniert for multiple ids) ──────────────── */
export function useBulkCancelSendungen() {
  const getSupabase = useSupabase();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (ids: string[]) => {
      const supabase = await getSupabase();
      const { error } = await supabase
        .from("sendungen")
        .update({ status: "storniert" })
        .in("id", ids);

      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["sendungen"] });
    },
  });
}
