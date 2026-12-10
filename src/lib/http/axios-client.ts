"use client";

import axios, { type AxiosError } from "axios";
import { tokenStore } from "@/lib/api/client";
import { isTokenExpired } from "@/lib/jwt";

/** Browser CSR client. Goes through the Next BFF so cookies + JWT stay on our origin. */
export const apiClient = axios.create({
  baseURL: "/api/v1",
  timeout: 12_000,
  headers: { "Content-Type": "application/json" },
  withCredentials: true,
});

let refreshInFlight: Promise<string | null> | null = null;

function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  const refreshToken = tokenStore.getRefresh();
  if (!refreshToken) return Promise.resolve(null);

  refreshInFlight = axios
    .post(
      "/api/v1/auth/refresh-token",
      { refreshToken },
      { withCredentials: true },
    )
    .then(({ data }) => {
      const access = data?.data?.accessToken ?? data?.accessToken;
      const nextRefresh = data?.data?.refreshToken ?? data?.refreshToken;
      if (!access || !nextRefresh) return null;

      tokenStore.setTokens(access, nextRefresh, tokenStore.getEmail() ?? undefined);
      return access as string;
    })
    .catch((error: unknown) => {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        tokenStore.clear();
      }
      return null;
    })
    .finally(() => {
      refreshInFlight = null;
    });

  return refreshInFlight;
}

apiClient.interceptors.request.use(async (config) => {
  let access = tokenStore.getAccess();
  if ((!access || isTokenExpired(access)) && tokenStore.getRefresh()) {
    const refreshedAccess = await refreshAccessToken();
    if (refreshedAccess) {
      access = refreshedAccess;
      config.headers["x-retry"] = "1";
    } else {
      access = tokenStore.getAccess();
      if (access && isTokenExpired(access)) access = null;
    }
  }
  if (access) {
    config.headers.Authorization = `Bearer ${access}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config;
    if (!original || error.response?.status !== 401 || original.headers["x-retry"] === "1") {
      return Promise.reject(error);
    }
    const access = await refreshAccessToken();
    if (access) {
      original.headers.Authorization = `Bearer ${access}`;
      original.headers["x-retry"] = "1";
      return apiClient(original);
    }
    return Promise.reject(error);
  },
);

export function axiosMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    return data?.message ?? error.message;
  }
  return error instanceof Error ? error.message : "Request failed";
}
