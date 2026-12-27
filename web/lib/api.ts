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

  /** A file, with word of how far it is (0 to 1): fetch can't tell that. Resolves with the status and the JSON that came back. */
  const apiUpload = useCallback(
    async (path: string, file: File, onProgress: (part: number) => void, signal: AbortSignal) => {
      const token = await getToken();
      return new Promise<{ status: number; body: unknown }>((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open("POST", `${API_URL}${path}`);
        if (token) request.setRequestHeader("Authorization", `Bearer ${token}`);
        request.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
        request.onload = () => {
          try {
            resolve({ status: request.status, body: JSON.parse(request.responseText) });
          } catch {
            reject(new Error("unreadable answer"));
          }
        };
        request.onerror = () => reject(new Error("unreachable"));
        request.onabort = () => reject(new DOMException("stopped", "AbortError"));
        if (signal.aborted) return request.onabort(new ProgressEvent("abort"));
        signal.addEventListener("abort", () => request.abort(), { once: true });
        const body = new FormData();
        body.append("file", file);
        request.send(body);
      });
    },
    [getToken],
  );

  return { apiFetch, apiSocket, apiUpload };
}
