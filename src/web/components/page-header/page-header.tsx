import type { ComponentChildren } from 'preact';
import './page-header.css';

interface PageHeaderProps {
  label: string;
  title: string;
  /** One sentence on what the page offers. */
  summary: string;
  /** Shown beside the title. */
  children?: ComponentChildren;
}

export function PageHeader({ label, title, summary, children }: PageHeaderProps) {
  return (
    <div class="mast">
      <div>
        <span class="eyebrow">{label}</span>
        <h1>{title}</h1>
        <p>{summary}</p>
      </div>
      {children}
    </div>
  );
}
