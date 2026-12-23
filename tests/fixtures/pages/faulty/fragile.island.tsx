import { useState } from 'preact/hooks';

/** Works until its button is pressed. */
export default function Fragile({ text }: { text: string }) {
  const [broken, setBroken] = useState(false);
  if (broken) throw new Error('Broken on purpose');
  return (
    <p>
      {text}{' '}
      <button type="button" data-needs-script onClick={() => setBroken(true)}>
        Break it
      </button>
    </p>
  );
}
