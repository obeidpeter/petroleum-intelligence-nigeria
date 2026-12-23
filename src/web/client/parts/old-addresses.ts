// The site used to be one page, and what followed the "#" named a part of it. Browsers never send
// that to the worker, so old links are sent on from here.
import { isId } from '../../../shared/ids.ts';
import { linkAddress } from '../../../shared/links.ts';

/** The names of the old pages, and the pages that took their place. */
const newPages: Record<string, { page: string; takesId?: true }> = {
  overview: { page: 'home' },
  atlas: { page: 'map', takesId: true },
  founders: { page: 'business', takesId: true },
  sources: { page: 'sources' },
  assistant: { page: 'ask' },
};

/** The new address for what followed the "#" of an old one, or undefined when it is no old one. */
export function newAddress(hash: string): string | undefined {
  const [name = '', id = ''] = hash.replace(/^#/, '').split('/');
  const target = Object.hasOwn(newPages, name) ? newPages[name] : undefined;
  if (!target) return undefined;
  return linkAddress(target.takesId && isId(id) ? `${target.page}/${id}` : target.page);
}

export default function followOldAddresses(): void {
  if (location.pathname !== '/') return;
  const follow = () => {
    const address = newAddress(location.hash);
    // Replaced, so that the Back button does not lead here again.
    if (address) location.replace(address);
  };
  follow();
  addEventListener('hashchange', follow);
}
