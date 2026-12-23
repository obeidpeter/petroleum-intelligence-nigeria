import { useEffect, useRef } from 'preact/hooks';
import { queryText } from '../../shared/links.ts';
import { writeQuery, type Parameters, type Values } from './query.ts';

/** Safari allows about three changes of the address in a second. */
const pause = 400;

/**
 * For an island: keeps its values in the address, so that the page can be shared, printed and
 * loaded again as it is shown. `parameters` are the ones with which the worker reads the address.
 * What other parts of the page have put into it stays, and no step is added to the history.
 */
export function useAddress<List extends Parameters>(values: Values<List>, parameters: List): void {
  const wanted = queryText(writeQuery(values, parameters));
  const shown = useRef(wanted);
  useEffect(() => {
    if (wanted === shown.current) return;
    const timer = setTimeout(() => {
      shown.current = wanted;
      const others = new URLSearchParams(location.search);
      for (const name of Object.keys(parameters)) others.delete(name);
      const rest = others.toString().replace(/%2C/g, ',');
      const query = [wanted.slice(1), rest].filter(Boolean).join('&');
      history.replaceState(
        history.state,
        '',
        location.pathname + (query && `?${query}`) + location.hash,
      );
    }, pause);
    return () => clearTimeout(timer);
  }, [wanted, parameters]);
}
