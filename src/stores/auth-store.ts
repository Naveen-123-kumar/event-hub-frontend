"use client";

import { create } from "zustand";
import { decodeAccessToken } from "@/lib/jwt";
import { tokenStore } from "@/lib/api/client";
import { loginRequest } from "@/lib/api/services";
import { apiClient } from "@/lib/http/axios-client";
import type { AuthUser, EmailOtpChallenge, UserRole } from "@/lib/types";

interface AuthState {
  user: AuthUser | null;
  hydrated: boolean;
  pendingEmailOtp: EmailOtpChallenge | null;
  hydrate: () => Promise<void>;
  patchUser: (patch: Partial<AuthUser>) => void;
  syncSessionState: () => () => void;
  /** Password step — email OTP challenge (no session) or session */
  beginPasswordLogin: (
    email: string,
    password: string,
  ) => Promise<
    | { kind: "session"; user: AuthUser }
    | { kind: "email_otp"; challenge: EmailOtpChallenge }
    | { kind: "session_already_active"; user: AuthUser }
  >;
  setSession: (accessToken: string, refreshToken: string, email?: string) => AuthUser | null;
  clearPendingEmailOtp: () => void;
  logout: () => void;
}

const LOGOUT_SYNC_KEY = "eh_logout_sync";
let logoutChannel: BroadcastChannel | null = null;

function clearLocalSessionState() {
  tokenStore.clear();
  useAuthStore.setState({
    user: null,
    hydrated: true,
    pendingEmailOtp: null,
  });
}

export function notifyOtherTabsOfLogout() {
  if (typeof window === "undefined") return;

  window.localStorage.setItem(LOGOUT_SYNC_KEY, String(Date.now()));
  logoutChannel?.postMessage({ type: "logout" });
}

function userFromToken(accessToken: string, email?: string): AuthUser | null {
  const payload = decodeAccessToken(accessToken);
  if (!payload) return null;
  return {
    id: payload.userId,
    role: payload.role as UserRole,
    organizationId: payload.organizationId,
    email: email ?? payload.email ?? tokenStore.getEmail() ?? "",
  };
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  hydrated: false,
  pendingEmailOtp: null,
  syncSessionState: () => {
    if (typeof window === "undefined") return () => undefined;

    const handleStorage = (event: StorageEvent) => {
      if (event.key === LOGOUT_SYNC_KEY) {
        clearLocalSessionState();
      }
    };

    const channelName = "eventhub-auth";
    if ("BroadcastChannel" in window) {
      logoutChannel = new BroadcastChannel(channelName);
      logoutChannel.onmessage = (event: MessageEvent) => {
        if (event.data?.type === "logout") {
          clearLocalSessionState();
        }
      };
    }

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
      logoutChannel?.close();
      logoutChannel = null;
    };
  },
  hydrate: async () => {
    try {
      const { data } = await apiClient.get("/auth/session");
      const session = data?.data as AuthUser | undefined;
      if (session?.id && session.role) {
        set({
          user: {
            id: session.id,
            email: session.email,
            role: session.role,
            organizationId: session.organizationId,
            name: session.name,
            phone: session.phone,
            isEmailVerified: session.isEmailVerified,
          },
          hydrated: true,
          pendingEmailOtp: null,
        });
        return;
      }
    } catch {
      tokenStore.clear();
    }
    set({ user: null, hydrated: true, pendingEmailOtp: null });
  },
  beginPasswordLogin: async (email, password) => {
    const result = await loginRequest(email, password);

    if ("sessionAlreadyActive" in result && result.sessionAlreadyActive) {
      const user = get().setSession(result.accessToken, result.refreshToken, result.email);
      if (!user) throw new Error("Could not read session");
      return { kind: "session_already_active", user };
    }

    if ("emailOtpRequired" in result && result.emailOtpRequired) {
      const challenge: EmailOtpChallenge = {
        emailOtpRequired: true,
        email: result.email,
        expiresAt: result.expiresAt,
        resendAfterSeconds: result.resendAfterSeconds,
        password,
      };
      set({ pendingEmailOtp: challenge });
      return { kind: "email_otp", challenge };
    }

    if ("accessToken" in result && result.accessToken && result.refreshToken) {
      const user = get().setSession(result.accessToken, result.refreshToken, email);
      if (!user) throw new Error("Could not read session");
      return { kind: "session", user };
    }

    throw new Error("Unexpected login response");
  },
  setSession: (accessToken, refreshToken, email) => {
    tokenStore.setTokens(accessToken, refreshToken, email);
    const user = userFromToken(accessToken, email);
    set({ user, hydrated: true, pendingEmailOtp: null });
    return user;
  },
  clearPendingEmailOtp: () => set({ pendingEmailOtp: null }),
  patchUser: (patch) => {
    const current = get().user;
    if (!current) return;
    set({ user: { ...current, ...patch } });
  },
  logout: () => {
    const refreshToken = tokenStore.getRefresh();
    void apiClient
      .post("/auth/logout", refreshToken ? { refreshToken } : {})
      .catch(() => undefined);
    tokenStore.clear();
    notifyOtherTabsOfLogout();
    set({ user: null, hydrated: true, pendingEmailOtp: null });
  },
}));
