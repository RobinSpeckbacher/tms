import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSupabase } from "./useSupabase";
import { useDepartment } from "@/components/providers/DepartmentProvider";

/* ── Types ─────────────────────────────────────────────────────────── */
export interface TruckSendung {
  id: string;
  truck_id: string;
  sendung_id: string;
  position: number;
  created_at: string;
}

/* ── Fetch all assignments ────────────────────────────────────────── */
export function useTruckSendungen() {
  const getSupabase = useSupabase();
  const { departmentIds } = useDepartment();

  return useQuery<TruckSendung[]>({
    queryKey: ["truck_sendungen", departmentIds],
    queryFn: async () => {
      const supabase = await getSupabase();
      const { data, error } = (await supabase
        .from("truck_sendungen")
        .select("*")
        .in("department_id", departmentIds)
        .order("position", { ascending: true })) as {
        data: TruckSendung[] | null;
        error: unknown;
      };

      if (error != null) throw error;
      return data ?? [];
    },
  });
}

/* ── Assign sendung to truck (atomic via RPC) ─────────────────────── */
export function useAssignSendung() {
  const getSupabase = useSupabase();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ truckId, sendungId }: { truckId: string; sendungId: string }) => {
      const supabase = await getSupabase();
      const { error } = await supabase.rpc("assign_sendung_to_truck", {
        p_truck_id: truckId,
        p_sendung_id: sendungId,
      });
      if (error != null) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["truck_sendungen"] });
      void queryClient.invalidateQueries({ queryKey: ["sendungen"] });
    },
  });
}

/* ── Unassign sendung from truck (atomic via RPC) ─────────────────── */
export function useUnassignSendung() {
  const getSupabase = useSupabase();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (sendungId: string) => {
      const supabase = await getSupabase();
      const { error } = await supabase.rpc("unassign_sendung_from_truck", {
        p_sendung_id: sendungId,
      });
      if (error != null) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["truck_sendungen"] });
      void queryClient.invalidateQueries({ queryKey: ["sendungen"] });
    },
  });
}
