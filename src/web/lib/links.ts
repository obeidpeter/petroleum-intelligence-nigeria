/** The address when it is a complete https address, otherwise undefined. */
export function httpsUrl(address: string): string | undefined {
  if (!/^https:\/\//i.test(address)) return undefined;
  try {
    new URL(address);
    return address;
  } catch {
    return undefined;
  }
}
