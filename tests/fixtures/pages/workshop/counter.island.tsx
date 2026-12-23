import { useEffect, useState } from 'preact/hooks';

/** Has two fields, a button and an effect, and reports when it starts and ends. */
export default function Counter({ label, start }: { label: string; start: number }) {
  const [count, setCount] = useState(start);
  const [words, setWords] = useState('');
  const [remark, setRemark] = useState('');
  useEffect(() => {
    dispatchEvent(new CustomEvent('counter', { detail: `${label} starts` }));
    return () => void dispatchEvent(new CustomEvent('counter', { detail: `${label} ends` }));
  }, []);
  return (
    <div>
      <label>
        {label}
        <input value={words} onInput={({ currentTarget }) => setWords(currentTarget.value)} />
      </label>
      <label>
        Remark
        <textarea value={remark} onInput={({ currentTarget }) => setRemark(currentTarget.value)} />
      </label>
      <button type="button" data-needs-script onClick={() => setCount(count + 1)}>
        Add one
      </button>
      <output>
        {count} {words} {remark}
      </output>
    </div>
  );
}
