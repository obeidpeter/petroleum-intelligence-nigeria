// Small class-conditional language models for how people ask for an output.
// Curated request fragments contain no records, answers, dates or test questions.
// The model can rank only these operations. It cannot choose a source or a value.
const training = {
  chart: [
    'chart of',
    'make a chart',
    'plot the trend',
    'draw a graph',
    'graph of',
    'visualise',
    'plot',
    'line chart',
    'show me a graph',
    'visualize',
  ],
  brief: [
    'draft a short briefing',
    'write a summary',
    'brief me on',
    'summarise the change',
    'summarize',
    'a briefing note',
    'give me a brief',
    'two sentence briefing',
    'summary of',
  ],
  file: [
    'export as csv',
    'csv download',
    'download a csv',
    'save as csv',
    'give me a spreadsheet',
    'download the data',
    'export monthly figures',
    'get a csv file',
  ],
  coverage: [
    'complete year',
    'complete set of figures',
    'which months are available',
    'do you have all months',
    'missing months',
    'how complete',
    'what months are published',
    'which months do you have',
  ],
  point: [
    'give me the number',
    'tell me the figure',
    'how much was it',
    'show the data',
    'what is our number',
    'please give me the monthly figure',
    'what is the value',
  ],
};
type Intent = keyof typeof training;
const vocabulary = new Set<string>();
const models = Object.entries(training).map(([intent, examples]) => {
  const counts = new Map<string, number>();
  const add = (key: string) => counts.set(key, (counts.get(key) ?? 0) + 1);
  let total = 0;
  for (const example of examples) {
    let prev = '^';
    for (const word of example.split(' ')) {
      add(word);
      add(prev + ' ' + word);
      add(prev + ' ');
      vocabulary.add(word);
      prev = word;
      total++;
    }
  }
  return { intent: intent as Intent, counts, total };
});

// Interpolate a smoothed bigram distribution with the model's unigram prior.
// Ties and weak evidence leave the original parser in charge.
export function requestIntent(words: string[]): Intent | undefined {
  const tokens = words.filter((word) => vocabulary.has(word));
  if (!tokens.length) return;
  const ranked = models
    .map(({ intent, counts, total }) => {
      let score = 0,
        prev = '^';
      for (const word of tokens) {
        const prior = ((counts.get(word) ?? 0) + 0.15) / (total + 0.15 * vocabulary.size);
        score += Math.log(
          ((counts.get(prev + ' ' + word) ?? 0) + 3 * prior) / ((counts.get(prev + ' ') ?? 0) + 3),
        );
        prev = word;
      }
      return { intent, score };
    })
    .sort((a, b) => b.score - a.score);
  const [best, second] = ranked;
  if (best && second && best.score - second.score > 0.55) return best.intent;
}
