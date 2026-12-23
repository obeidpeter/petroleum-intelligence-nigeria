import type { ComponentChildren } from 'preact';
import './document-list.css';

/** A list of cited documents. The children are its <li> elements. */
export const DocumentList = ({ children }: { children: ComponentChildren }) => (
  <ul class="document-list">{children}</ul>
);
