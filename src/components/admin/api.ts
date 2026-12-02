// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function api(url: string, method = "GET", body?: unknown): Promise<{ ok: boolean; status: number; data: any }> {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export type AdminMe = { id: number; email: string; name: string; role: "owner" | "moderator"; phone: string | null };
