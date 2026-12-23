import type { Ref } from 'preact';
import { Icon } from '../components/icon/icon.tsx';
import { navigationGroups, type Page } from './page.ts';
import './topbar.css';

interface TopbarProps {
  page: Page;
  menuOpen: boolean;
  menuRef: Ref<HTMLButtonElement>;
  onMenu: () => void;
}

export function Topbar({ page, menuOpen, menuRef, onMenu }: TopbarProps) {
  const group = navigationGroups.find(({ id }) => id === page.group);
  return (
    <header class="topbar">
      <div class="crumb">
        <button
          type="button"
          class="icon-button menu"
          ref={menuRef}
          aria-controls="sidebar"
          aria-expanded={menuOpen}
          aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
          onClick={onMenu}
        >
          <Icon name="menu" />
        </button>
        <span class="crumb-section">{group?.section}</span>
        <span class="crumb-spacer">/</span>
        <strong>{page.title}</strong>
      </div>
      <a class="top-link" href="#sources">
        <Icon name="book" />
        <span>Data sources</span>
      </a>
    </header>
  );
}
