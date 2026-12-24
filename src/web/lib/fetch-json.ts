/**
 * Reads JSON from this site, such as a file under /data/v1/. Rejects when the answer is not a
 * success, and when the signal cancels the request.
 */
export async function fetchJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, signal ? { signal } : {});
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return (await response.json()) as T;
}
