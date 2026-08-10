const MAX_ERROR_BODY = 240;

export async function readProviderJson<T>(response: Response, label: string): Promise<T> {
  const body = await response.text();
  if (!response.ok) {
    const detail = body.replace(/\s+/g, ' ').slice(0, MAX_ERROR_BODY);
    throw new Error(`${label} HTTP ${response.status}${detail ? `: ${detail}` : ''}`);
  }
  try {
    return JSON.parse(body) as T;
  } catch {
    throw new Error(`${label} returned invalid JSON`);
  }
}
