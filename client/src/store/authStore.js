import { create } from "zustand";

export const useAuthStore = create((set) => ({
  user: null,
  accessToken: localStorage.getItem("teamup_access_token"),
  isBootstrapped: false,
  setSession: ({ user, accessToken }) => {
    localStorage.setItem("teamup_access_token", accessToken);
    set({ user, accessToken, isBootstrapped: true });
  },
  clearSession: () => {
    localStorage.removeItem("teamup_access_token");
    set({ user: null, accessToken: null, isBootstrapped: true });
  },
  setUser: (user) => set({ user, isBootstrapped: true })
}));
