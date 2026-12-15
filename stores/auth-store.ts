import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { AuthUser } from "@/types";

import { events } from "@/services/demo/events";
import { requireDemo } from "@/lib/app-mode";

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  hasHydrated: boolean;
  setAuth: (user: AuthUser, accessToken: string, refreshToken: string) => void;
  logout: () => void;
  isAuthenticated: () => boolean;
  setHasHydrated: (hasHydrated: boolean) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      hasHydrated: false,

      setAuth: (user, accessToken) => {
        requireDemo();
        if (!accessToken.startsWith("demo:")) throw new Error("Invalid demo session");
        events.disconnect();
        set({ user, accessToken, refreshToken: "" });
      },

      logout: () => {
        events.disconnect();
        set({ user: null, accessToken: null, refreshToken: null });
      },

      isAuthenticated: () => Boolean(get().accessToken?.startsWith("demo:") && get().user),

      setHasHydrated: (hasHydrated) => {
        set({ hasHydrated });
      },
    }),
    {
      name: "serveflow.demo.session",
      storage: createJSONStorage(() => sessionStorage),
      merge: (saved, current) => {
        const session = saved as Partial<AuthState> | null;
        const token = session?.accessToken;
        const user = session?.user;
        if (typeof token !== "string" || !user || typeof user.name !== "string" || typeof user.role !== "string"
          || !/^demo:[a-f0-9-]{36}:[1-9]$/.test(token) || !token.endsWith(":" + user.id)) return current;
        return { ...current, accessToken: token, user, refreshToken: "" };
      },
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) state.setHasHydrated(true);
        else queueMicrotask(() => useAuthStore.setState({ hasHydrated: true }));
      },
    },
  ),
);
