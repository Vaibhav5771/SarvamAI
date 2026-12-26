"use client";

import { useAuth } from "@clerk/nextjs";
import { useCallback } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/**
 * The one fetch wrapper. Nothing else talks to FastAPI directly — every
 * call needs the Bearer token, since the cross-origin Vercel -> Render
 * deploy means the __session cookie never carries.
 */
export function useApi() {
  const { getToken } = useAuth();

  const apiFetch = useCallback(
    async (path: string, init: RequestInit = {}) => {
      const token = await getToken();
      const headers = new Headers(init.headers);
      if (token) headers.set("Authorization", `Bearer ${token}`);
      return fetch(`${API_URL}${path}`, { ...init, headers });
    },
    [getToken],
  );

  /** A browser can't put headers on a socket, so the token goes in the first message instead. */
  const apiSocket = useCallback(
    async (path: string, hello: Record<string, unknown>) => {
      const token = await getToken();
      const socket = new WebSocket(`${API_URL.replace(/^http/, "ws")}${path}`);
      socket.onopen = () => socket.send(JSON.stringify({ ...hello, token }));
      return socket;
    },
    [getToken],
  );

  return { apiFetch, apiSocket };
}
