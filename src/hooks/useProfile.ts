import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { User } from "@supabase/supabase-js";

export type Profile = {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  status: "pending" | "approved" | "rejected";
  daily_limit: number;
};

export function useSessionUser() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user ?? null);
    });
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setLoading(false);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return { user, loading };
}

export function useProfile() {
  const { user, loading: userLoading } = useSessionUser();

  const profileQuery = useQuery({
    queryKey: ["profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id,email,full_name,avatar_url,status,daily_limit")
        .eq("id", user!.id)
        .single();
      if (error) throw error;
      return data as Profile;
    },
  });

  const rolesQuery = useQuery({
    queryKey: ["roles", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user!.id);
      if (error) throw error;
      return (data ?? []).map((r) => r.role as "admin" | "user");
    },
  });

  const isOwner = user?.email?.toLowerCase() === "jotapedrof98@gmail.com";
  let finalProfile = profileQuery.data;
  if (isOwner && finalProfile) {
    finalProfile = {
      ...finalProfile,
      status: "approved",
    };
  }

  let finalRoles = rolesQuery.data ?? [];
  if (isOwner && !finalRoles.includes("admin")) {
    finalRoles = [...finalRoles, "admin"];
  }

  return {
    user,
    loading: userLoading || profileQuery.isLoading || rolesQuery.isLoading,
    profile: finalProfile,
    roles: finalRoles,
    isAdmin: isOwner || finalRoles.includes("admin"),
    refetch: () => {
      profileQuery.refetch();
      rolesQuery.refetch();
    },
  };
}
