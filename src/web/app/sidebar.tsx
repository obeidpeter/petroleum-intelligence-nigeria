import type { Ref } from 'preact';
import { Icon } from '../components/icon/icon.tsx';
import { navigationGroups, type Page } from './page.ts';
import { homePage, pages } from './pages.ts';
import './sidebar.css';

interface SidebarProps {
  current: Page | undefined;
  open: boolean;
  elementRef: Ref<HTMLElement>;
}

export function Sidebar({ current, open, elementRef }: SidebarProps) {
  return (
    <aside class={open ? 'sidebar open' : 'sidebar'} id="sidebar" ref={elementRef}>
      <a class="brand" href={`#${homePage.path}`}>
        <Icon name="brand" class="brand-mark" />
        <span>
          Petroleum Intelligence<span class="brand-country">NIGERIA</span>
        </span>
      </a>
      <nav aria-label="Main navigation">
        {navigationGroups.map((group) => (
          <Group
            key={group.id}
            label={group.label}
            pages={pages.filter((page) => page.group === group.id)}
            current={current}
          />
        ))}
      </nav>
      <div class="sidebar-foot">
        <span class="pulse" />
        <div>
          Ministry review pilot<small>Public data edition</small>
        </div>
      </div>
    </aside>
  );
}

interface GroupProps {
  label: string;
  pages: readonly Page[];
  current: Page | undefined;
}

const Group = ({ label, pages, current }: GroupProps) => (
  <>
    <p class="nav-group">{label}</p>
    {pages.map((page) => (
      <a key={page.id} href={`#${page.path}`} aria-current={page === current ? 'page' : undefined}>
        <Icon name={page.icon} />
        {page.title}
      </a>
    ))}
  </>
);
