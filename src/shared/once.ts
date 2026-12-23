/**
 * Remembers the result for each object, so that something expensive is worked out once for a
 * dataset and not for each question. The result goes when the object does.
 */
export function oncePer<Key extends object, Result>(
  build: (key: Key) => Result,
): (key: Key) => Result {
  const results = new WeakMap<Key, { result: Result }>();
  return (key) => {
    let known = results.get(key);
    if (!known) {
      known = { result: build(key) };
      results.set(key, known);
    }
    return known.result;
  };
}
