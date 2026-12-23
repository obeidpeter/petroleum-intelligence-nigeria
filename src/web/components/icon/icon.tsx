import type { ComponentChildren } from 'preact';
import './icon.css';

const shapes = {
  brand: (
    <>
      <path d="M12 2s-6 7-6 12a6 6 0 1 0 12 0c0-2.5-1.5-5-2.5-6.5-.4 2-1.5 3.3-3.5 4.5 1-3 1-6 0-10Z" />
      <path d="M10 17c1 1.5 3 1.5 4 0" />
    </>
  ),
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  map: (
    <>
      <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3Z" />
      <path d="M9 3v15m6-12v15" />
    </>
  ),
  sparkle: (
    <path d="M12 2c.6 5.7 2.6 7.7 8 8-5.4.5-7.4 2.5-8 8-.5-5.5-2.5-7.5-8-8 5.5-.3 7.5-2.3 8-8Zm6 13v6m-3-3h6M5 2v5M2.5 4.5h5" />
  ),
  briefcase: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M9 7V4h6v3M3 13h18m-11 0v2h4v-2" />
    </>
  ),
  book: <path d="M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1Zm0 0v14" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3v5m10-5v5M3 10h18" />
    </>
  ),
  oil: (
    <>
      <path d="M12 3s-6 6.8-6 11a6 6 0 1 0 12 0c0-4.2-6-11-6-11Z" />
      <path d="M9 15a3 3 0 0 0 3 3" />
    </>
  ),
  gas: (
    <path d="M12 3c1 5-5 6-5 11a5 5 0 0 0 10 0c0-2.3-1-4-2.4-5.2-.2 2-1.4 3.2-2.6 3.5 1.3-3 1-6 0-9.3Z" />
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5m0-8v.1" />
    </>
  ),
  download: <path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4" />,
  file: (
    <>
      <path d="M5 3h9l5 5v13H5Z" />
      <path d="M14 3v6h5M8 13h8m-8 4h6" />
    </>
  ),
} satisfies Record<string, ComponentChildren>;

export type IconName = keyof typeof shapes;

/** A decorative drawing. Assistive technology skips it, so the control needs its own name. */
export function Icon({ name, class: extra }: { name: IconName; class?: string }) {
  return (
    <span class={extra ? `icon ${extra}` : 'icon'}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        {shapes[name]}
      </svg>
    </span>
  );
}
