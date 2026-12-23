import type { ComponentChildren } from 'preact';

interface Props {
  id: string;
  /** What the field finds, for screen readers. */
  label: string;
  /** The same in as many words as fit into the field. */
  placeholder: string;
  value?: string | undefined;
}

/**
 * The field for words to search the site with. It stands in a form that leads to the search page and
 * works without scripts. src/web/client/parts/find-box.ts adds suggestions while the reader types.
 */
export const FindBox = ({ id, label, placeholder, value }: Props) => (
  <div class="find-box" data-find-box>
    <label class="sr" for={id}>
      {label}
    </label>
    <input
      class="field-input"
      id={id}
      name="q"
      type="search"
      value={value}
      placeholder={placeholder}
      autocomplete="off"
      autocapitalize="off"
      spellcheck={false}
      enterkeyhint="search"
      maxlength={100}
    />
  </div>
);

interface HitsProps {
  /** Different for every list on a page. */
  id: string;
  hits: readonly { name: string; kind: string }[];
  /** The place of the chosen one. */
  chosen?: number;
  note?: ComponentChildren;
}

/**
 * The suggestions as the script draws them, for the gallery: a page never writes them itself. The
 * script and this component use the same classes and roles.
 */
export const FindHits = ({ id, hits, chosen, note }: HitsProps) => (
  <div class="find-box-hits">
    {note && <p class="find-box-note">{note}</p>}
    {hits.length > 0 && (
      <div id={id} role="listbox" aria-label="Suggestions">
        {hits.map(({ name, kind }, index) => (
          <div role="option" aria-selected={index === chosen} key={`${name} ${kind}`}>
            <span>{name}</span>
            <small>{kind}</small>
          </div>
        ))}
        <div class="find-box-all" role="option" aria-selected={chosen === hits.length}>
          All results
        </div>
      </div>
    )}
  </div>
);
