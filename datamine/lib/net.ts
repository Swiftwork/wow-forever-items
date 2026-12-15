// All outside requests go through here, so `--local` / `--offline` runs really stay off the network.
export const OFFLINE = process.argv.includes('--offline') || process.argv.includes('--local');

export async function get(url: string, headers: Record<string, string> = {}): Promise<Response> {
  if (OFFLINE) throw new Error(`${url}: not cached (offline run)`);
  return fetch(url, { headers });
}
