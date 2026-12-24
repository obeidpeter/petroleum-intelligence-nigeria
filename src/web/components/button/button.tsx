import type { ButtonHTMLAttributes, ComponentChildren } from 'preact';
import type { Query } from '../../../shared/links.ts';
import { ExternalLink } from '../link/external-link.tsx';
import { FileLink, SiteLink, type LinkLook } from '../link/site-link.tsx';

interface Look {
  /** The one action of a view that matters most. There is at most one of these. */
  main?: boolean;
}

const classes = ({ main }: Look) => (main ? 'button button-main' : 'button');

interface ButtonProps extends Look, Omit<ButtonHTMLAttributes, 'class' | 'className'> {
  /** For a button that stays pressed. Leave it out for one that does something once. */
  pressed?: boolean;
  /** True when the button does nothing without scripts. It is not shown then. */
  needsScript?: boolean;
}

/** Says what it does: "Download CSV", "Copy the link". */
export function Button({ main, pressed, needsScript, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      class={classes({ main: main ?? false })}
      aria-pressed={pressed}
      data-needs-script={needsScript ? '' : undefined}
    />
  );
}

type Target =
  | { to: string; query?: Query; place?: string }
  | { href: string }
  /** A file of this site, which the browser saves. */
  | { file: `/${string}` };

/** A link that looks like a button, for the next step of the reader. */
export function LinkButton({
  main,
  ...props
}: Look & Target & Omit<LinkLook, 'class'>): ReturnType<typeof SiteLink> {
  const look = classes({ main: main ?? false });
  if ('to' in props) return <SiteLink {...props} class={look} />;
  if ('href' in props) return <ExternalLink {...props} class={look} />;
  const { file, ...rest } = props;
  return <FileLink {...rest} href={file} download class={look} />;
}

/** A button that reads like a link, for a small action inside a text. */
export const TextButton = ({
  needsScript,
  type = 'button',
  ...rest
}: Omit<ButtonProps, 'main' | 'pressed'>) => (
  <button
    {...rest}
    type={type}
    class="button-text"
    data-needs-script={needsScript ? '' : undefined}
  />
);

/** Buttons side by side. They wrap when there is no room. */
export const ButtonRow = ({ children }: { children: ComponentChildren }) => (
  <div class="button-row">{children}</div>
);

interface CopyProps {
  /** What to copy: the id of an element, or "address" for the address of the page. */
  from: `#${string}` | 'address';
  /** The sentence that is shown and read out afterwards. */
  said?: string;
  /** True for a text that should end with the address of the page, or another address of this site. */
  withAddress?: boolean | string;
  children: ComponentChildren;
}

/** src/web/client/parts/copy-buttons.ts copies the text and writes the result beside the button. */
export const CopyButton = ({ from, said = 'Copied.', withAddress, children }: CopyProps) => (
  <span class="button-copy" data-needs-script>
    <button
      type="button"
      class="button"
      data-copy={from}
      data-say={said}
      data-with-address={withAddress === true ? '' : withAddress || undefined}
    >
      {children}
    </button>
    <span class="button-said" role="status" />
  </span>
);
