/** The address when it is a complete https address, otherwise undefined. */
export function httpsUrl(address: string): string | undefined {
  return /^https:\/\//i.test(address) && URL.canParse(address) ? address : undefined;
}
