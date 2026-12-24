/** Works in the worker and throws in every browser. */
export default function Broken({ text }: { text: string }) {
  if (typeof document === 'object') throw new Error('Broken on purpose');
  return (
    <p>
      {text}
      <button type="button" data-needs-script>
        Never shown
      </button>
    </p>
  );
}
