import './swatch.css';

/** A dot in the colour of a map layer. */
export const Swatch = ({ colour }: { colour: string | undefined }) => (
  <i class="swatch" style={`--swatch:${colour}`} />
);
