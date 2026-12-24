// Messages that ask nothing, or nothing that the site is about: anger, praise, good wishes, bad
// news, what people say of themselves, a test, another language. A message counts as one of them
// only as a whole, so that no question is ever hidden behind it.
import type { TaggedQuestion } from '../../contract.ts';
import { spansOf, wordsOf } from '../../taggers/span.ts';

interface Remark {
  title: string;
  /** How the message was read. */
  reading: string;
  test: (words: string, q: TaggedQuestion) => boolean;
}

/** "08031234567", "+234 803 123 4567": no sum of money is written like this. */
export const phoneNumber =
  /(?<![\d,.₦])(?:\+ ?\d[\d ()-]{7,14}\d|(?:0|234[ -]?)[789](?:[ -]?\d){9})(?![\d,.]*\d)/;
const isAsked = ({ original }: TaggedQuestion) => original.includes('?');

/** True when the message has nothing but these words, and at least one of the first list. */
const onlyWords = (telling: string, others: string) => {
  const all = new RegExp(`^(?:(?:${telling}|${others})(?: |$))+$`);
  const one = new RegExp(`(?:^| )(?:${telling})(?= |$)`);
  return (words: string) => one.test(words) && all.test(words);
};

const people = 'you|your|yours|u|sir|ma|madam|oga|boss|guy|guys|man|my|bro|people|friend|dear';
const filling =
  'a|an|the|this|that|it|is|are|was|be|so|too|very|really|just|much|well|o|oh|abeg|please|and|for|me|i|we|to|of|all|at|now|don';
const itself =
  'answers?|replys?|repl(?:y|ies)|assistant|app|bot|robot|site|website|thing|machine|ai';

const isAnger = onlyWords(
  'stupid|idiots?|idiotic|fools?|foolish|useless|dumb|mumu|mad|crazy|rubbish|nonsense|yeye|olodo|trash|garbage|silly|senseless|liars?|lying|hate',
  `${people}|${filling}|${itself}|why|how|no|not|know|do|does|don ?t|can ?t|anything|nothing|sense|head|get|have|such|complete|total|say|talk|think|big|bloody|wrong|try|again`,
);
const isPraise = onlyWords(
  'thanks?|thx|tnx|gode|weldone|welldone|kudos|bravo|nice|great|good|correct|perfect|excellent|brilliant|helped|helpful|sweet|love|try|tried|appreciate|appreciated',
  `${people}|${filling}|${itself}|one|work|job|done|do|did|has|have|info|information|help|lot|plenty|many|indeed|sha|jare|like|as|always|again|god|bless`,
);
/** "Is it good", "are you correct" ask something. */
const asksSomething =
  /^(is|are|was|do|does|did|can|could|will|would|should|may|must|has|have|what|which|when|where|who|why|how) (?!gode)/;

/** What Yoruba, Hausa, Igbo, French, Spanish and Portuguese questions are made of. */
const otherLanguages = [
  'elo|ni|epo|loni|melo|bawo|nibo|kini|naa|fun|lati|ninu|owo|ewo|wa|awon|petirolu',
  'nawa|ne|mai|fetur|yaya|ina|yau|da|kudin|najeriya|shin|akwai|menene|wane|lita|yanzu',
  'ego|ole|mmanu|ugbu|gini|kedu|taa|bu|na|nke|olee|ebe|ka|naijiria|maka',
  'quelle?s?|est|la|le|les|des|du|une?|en|combien|prix|de|et|dans|pour|sont|petrole|gaz|nigeriane?',
  'cual|cuanto|cuanta|es|el|la|los|las|de|en|del|produccion|petroleo|precio|que|fue',
  'qual|quanto|quanta|foi|o|a|os|da|do|em|no|na|producao|petroleo|preco|que',
].map((words) => new RegExp(`^(?:${words})$`));

function isOtherLanguage({ tokens }: TaggedQuestion): boolean {
  const words = tokens.map(({ surface }) =>
    surface
      .normalize('NFD')
      .replace(/\p{Mn}/gu, '')
      .toLowerCase(),
  );
  if (words.some((word) => /^(the|is|are|what|how|when|which|who|of|for|much|many)$/.test(word)))
    return false;
  if (words.some((word) => /[^\p{Script=Latin}\p{N}\p{P}\p{S}\s]/u.test(word))) return true;
  return otherLanguages.some((language) => {
    const own = new Set(words.filter((word) => language.test(word)));
    return own.size > 2 || (own.size === 2 && own.size * 2 >= words.length && words.length > 2);
  });
}

const kin =
  'husband|wife|father|mother|dad|mum|mom|papa|mama|brother|sister|son|daughter|uncle|aunt|aunty|cousin|friend|neighbou?r|boss|oga|child|children|family|people|parents|pikin';
const badNews = new RegExp(
  `^(?:i|we|my|our|a|the) .*(?:${kin}|man|woman|somebody|someone|worker|colleague|driver)s? .*\\b(?:died|dead|die|killed|burnt|injured|drowned|passed (?:away|on)|late)\\b|^(?:i|we) (?:have |just )?lost (?:my|our) `,
);
/** "My brother works for an oil company": said, and nothing asked. */
const ofThemselves = new RegExp(
  `^(?:(?:my|our) (?:\\w+ )?(?:${kin}) (?:\\w+ )?|i (?:just |also )?|we |i am |we are )(?:works?|working|lives?|living|from|stays?|stud(?:y|ies)|studying|teach(?:es)?|drives?|came|comes?|is|was|a|an)\\b`,
);
const wanting =
  /\b(want|wants|need|needs|looking|like|plan|planning|hope|help|how|what|which|when|where|who|why|whether|if|can|must|should|may|buy|start|open|apply|tell|show)\b/;

const readsEnglish = 'This assistant reads English and Nigerian Pidgin. Please ask in one of them';

const remarks: readonly Remark[] = [
  {
    title: 'This assistant cannot call or write to anyone. Ask here what you want to know',
    reading: 'A phone number, and no question.',
    test: (words, { original }) =>
      phoneNumber.test(original) &&
      /^(?:(?:hello|hi|please|my|your|the|is|this|it|call|text|reach|contact|whatsapp|phone|number|line|me|us|on|at|via|and|or|back|now|am|i|plus|[+()-]|\d+)(?: |$))+$/.test(
        words.replace(/(?<=\d)[,.-](?=\d)/g, ''),
      ),
  },
  {
    title: 'A number alone does not say what you want to know. Please ask the whole question',
    reading: 'A number, and no question.',
    // Four digits may be a year, and 50,000 or more a sum of money.
    test: (_, { original }) => {
      const text = original.trim();
      if (!/^[+(]?\d[\d\s,.()+-]*$/.test(text)) return false;
      const amount = /^\d{1,9}$|^\d{1,3}(,\d{3})+$/.test(text)
        ? Number(text.replaceAll(',', ''))
        : 0;
      return !/^(19|20)\d\d$/.test(text) && (amount < 50_000 || amount >= 1e9);
    },
  },
  {
    title: 'Sorry that this was no help. Please try other words when you are ready',
    reading: 'No question yet.',
    test: isAnger,
  },
  {
    title: 'You are welcome',
    reading: 'Thanks.',
    test: (words, q) => isPraise(words) && !asksSomething.test(words) && !isAsked(q),
  },
  {
    title: 'Thank you, and the same to you',
    reading: 'Good wishes.',
    test: (words) =>
      /^(?:(?:i|we|and|a|wish|wishing|you|u|have|very) )*(?:merry|happy|blessed|prosperous|compliments of) (?:\w+ ){0,3}?(?:christmas|xmas|season|year|month|week|easter|salla?h|eid|ramadan|birthday|sunday|weekend|holidays?|independence|day)(?: (?:to|and|in|advance|day|you|u|your|all|everyone|family|o|sir|ma|the|a|happy|prosperous|new|year|once|again))*$|^(?:eid mubarak|barka da sallah|seasons? greetings)\b/.test(
        words,
      ),
  },
  {
    title: 'I am sorry to hear that',
    reading: 'Bad news, and no question.',
    test: (words, q) => badNews.test(words) && !wanting.test(words) && !isAsked(q),
  },
  {
    title: 'What would you like to know about petroleum in Nigeria?',
    reading: 'Something about yourself, and no question.',
    test: (words, q) =>
      ofThemselves.test(words) &&
      !wanting.test(words) &&
      !isAsked(q) &&
      !q.spans.some(({ type, end }) =>
        type === 'measure'
          ? !/^(compan(y|ies)|firms?|sector|industry|business|fields?)$/.test(
              q.tokens[end]?.text ?? '',
            )
          : /^(topic|operation)$/.test(type),
      ),
  },
  {
    title: 'It works. Ask me about petroleum in Nigeria',
    reading: 'A test.',
    test: (words) =>
      /^(?:(?:this is |just )?(?:a )?(?:tests?|testing)(?: (?:test|testing|only|one|two|three|1|2|3|12|123))*|ping|is it working|are you working|(?:is|are) (?:this|it|you) (?:on|working|online|active|available|awake|live))$/.test(
        words,
      ),
  },
  {
    title: readsEnglish,
    reading: 'A message in another language.',
    test: (_, q) => isOtherLanguage(q),
  },
];

/** What the whole message is, when it asks nothing. */
export function remarkIn(q: TaggedQuestion): Remark | undefined {
  // "Is the price good" with a figure, "gas is leaking": there is something to answer.
  if (
    q.tokens.length > 25 ||
    spansOf(q, 'topic').some(({ value }) => value.ids.includes('emergency'))
  )
    return undefined;
  const words = wordsOf(q);
  return remarks.find(({ test }) => test(words, q));
}
