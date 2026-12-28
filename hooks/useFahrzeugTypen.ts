import { useQuery } from "@tanstack/react-query";
import { useSupabase } from "./useSupabase";

export interface FahrzeugTyp {
  id: string;
  label: string;
}

export function useFahrzeugTypen() {
  const getSupabase = useSupabase();

  return useQuery<FahrzeugTyp[]>({
    queryKey: ["fahrzeug_typen"],
    queryFn: async () => {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .from("fahrzeug_typen")
        .select("id, label")
        .order("label");

      if (error) throw error;
      return data;
    },
  });
}
