import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api.js";
import { useAuthStore } from "../store/authStore.js";

export default function SessionBootstrap() {
  const token = useAuthStore((state) => state.accessToken);
  const setUser = useAuthStore((state) => state.setUser);
  const clearSession = useAuthStore((state) => state.clearSession);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["auth", "me", token],
    enabled: Boolean(token),
    retry: false,
    queryFn: async () => (await api.get("/auth/me")).data.data.user
  });

  useEffect(() => {
    if (data) setUser(data);
    else if (isError) clearSession();
    else if (!token && !isLoading) clearSession();
  }, [data, isError, isLoading, token, setUser, clearSession]);

  return null;
}
