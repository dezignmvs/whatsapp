const rawApiUrl = (import.meta.env.VITE_API_URL || "")
  .trim()
  .replace(/^value:\s*/i, "");

export const API_BASE_URL = rawApiUrl.replace(/\/+$/, "");

export function apiUrl(path: string): string {
  if (!path) return API_BASE_URL;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}
