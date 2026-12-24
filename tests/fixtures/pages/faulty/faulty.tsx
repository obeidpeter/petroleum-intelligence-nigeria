import { Island } from '../island.tsx';

export const FaultyPage = () => (
  <>
    <h1>Faulty islands</h1>
    <section id="broken" aria-label="Broken">
      <Island of="faulty/broken" when="now" props={{ text: 'Written by the worker' }} />
    </section>
    <section id="fragile" aria-label="Fragile">
      <Island of="faulty/fragile" when="now" props={{ text: 'Still correct </script>' }} />
    </section>
    <section id="healthy" aria-label="Healthy">
      <Island of="workshop/counter" when="now" props={{ label: 'Healthy', start: 1 }} />
    </section>
  </>
);
