// Greetings, thanks and questions about the assistant itself, in English, Pidgin, Yoruba, Hausa and
// Igbo. Many of the phrases also start a real question: "how far" greets, and "how far below the
// average" does not. So a phrase counts only where it is a complete part of the message.
import type { Question, SmalltalkValue, Tagger } from '../../contract.ts';
import { breaks, phraseList } from '../phrases.ts';
import { range, spanOf } from '../span.ts';

interface Talk {
  act: SmalltalkValue['act'];
  /** The words are small talk whatever follows them: "hello", "thank you". */
  isClear: boolean;
}

// The words of a question arrive in plain letters, and with "wetin" read as "what", "dey" as "is",
// "una" as "your" and "abeg" as "please". The phrases after a "!" are clear whatever follows them.
const talk = phraseList<Talk>(
  Object.entries({
    greeting:
      'morning|afternoon|evening|greetings|howdy|yo, how far, ' +
      'how your|you side|end|people|family|area, how body|market|family|work|things|now, how you|your is|are|do|doing? today?, ' +
      'how are you|your|things doing? today?, how is it going, ' +
      'how is everything|work|life|your day, how do you do, ' +
      'what is up|sup|happen|happening, whats up|sup, sup|wassup, nice to meet you ! ' +
      'hello|hi|hey there?, good morning|afternoon|evening|day, bawo ni, ' +
      'e ku? kaaro|kaaaro|kaasan|kaaasan|kaale|kaabo|irole|osan, ' +
      'ekaaro|ekaasan|ekaale|kaabo, sannu da? zuwa?, ina kwana|wuni|yini, ' +
      'barka da? safiya|rana|yamma, salamu|salam alaikum|aleikum, kedu|ndewo|nnoo|nno, ' +
      'ututu oma',
    thanks:
      'i|we really? appreciate it?, much appreciated, you do well|good|great, you don try, ' +
      'you too? try, well done, good|nice|great job|work, e se gan?, ese gan?, ' +
      'you are the? best|great|good|amazing|smart|helpful|wonderful, ' +
      'i really? love|like you|this|it, na gode sosai? ! ' +
      'thanks, thanks so? very? much|plenty, thanks a? lot|bunch|million, ' +
      'thanks for your|the? help|time|answer|information, thank you so? very? much?, ' +
      'thank you for your|the? help|time|answer|information, many thanks, god bless you?, ' +
      'nagode|daalu|dalu|imela|modupe',
    farewell:
      'see you later|soon|tomorrow|around?, talk to you later|soon, ' +
      'have a good|nice|great day|night|evening|weekend, take care|later|laters, ' +
      'that is|be all for? now?, ka? odi|omesia ! ' +
      'bye|goodbye bye?, bye for now, good night|bye, o dabo, odabo, ' +
      'sai anjima|gobe|wata rana?',
    courtesy:
      'ok|okay|alright|oya, all right, no problem|problems|wahala|worries|vex|shaking, ' +
      'sorry|please, excuse me, i am sorry, i see|understand, got it, never mind, ' +
      'great|nice|cool|fine|perfect|awesome|wonderful|excellent|understood|noted, ' +
      'very? good|correct, you are welcome, lol|haha|hahaha, ' +
      'you are a? useless|stupid|foolish|dumb|mad|slow|rubbish, ' +
      'why are you so? useless|stupid|slow|bad, mumu|nonsense|rubbish|useless, ' +
      'can|let we|us chat|talk|gist, i am bored|confused|tired',
    followup:
      'more|again|next|continue|both|explain|why|how|when|where|others, go on, ' +
      'the? next month|week|year, ' +
      'tell|show|give me? some? more, what|anything else, all of? them|it|those, ' +
      'the? first|second|third|last|other|next|same one|thing?, option|number 1|2|3|4, ' +
      'explain it? again|better|more|further, say it|that? again, how long|many|come, ' +
      'not what i asked|want|meant',
    capabilities:
      'what can|could you do|answer|help, what can|could you do|help|assist for|me with?, ' +
      'what can|could you do for me, what else? can you tell me, ' +
      'what you can|fit do|answer|tell for? me?, what can|fit you do, what do you know do?, ' +
      'what do you do|know|cover|offer, what is your name|job|work|purpose, ' +
      'what|who are|is you, what else? can|may|should|fit i|we ask you? here?, ' +
      'what i|we can|fit ask you? here?, ' +
      'what|which kind|type|sort? of? questions can|may|should|fit i|we ask you? here?, ' +
      'what|which questions can|do you answer|understand, ' +
      'how can|could|do|will|fit you help me|us?, how do|can|should i|we use this|it|you, ' +
      'how do|can|should i|we use this|the site|website|assistant|tool|chatbot|bot|app, ' +
      'how does|do this|it|you work, ' +
      'are|is you a|an? ai? robot|bot|chatbot|machine|computer|ai|human|person|assistant, ' +
      'are|is you a? real human|person, are|is you real|human|there, ' +
      'who made|built|created|owns|runs you|this, who am i talking|chatting to|with, ' +
      'tell me about you|yourself, introduce yourself, i|we need|want? some? help, ' +
      'help me|us?, can|could|will you help me|us?, ' +
      'give|show me|us some? example|examples|sample questions?, ' +
      'example|examples|sample questions?, menu|commands|options|instructions',
  }).flatMap(([act, text]) =>
    text
      .split(' ! ')
      .flatMap((phrases, isClear) =>
        phrases
          .split(', ')
          .map((phrase): [string, Talk] => [
            phrase,
            { act: act as Talk['act'], isClear: isClear > 0 },
          ]),
      ),
  ),
);

/** How a person is spoken to, after a greeting. */
const address =
  /^(sir|madam|ma|sirs|chairman|boss|oga|dear|friend|friends|bro|bros|brother|sister|sis|guy|guys|my|man|team|everyone|all|there|o|oh|ooo|sha|jare|na|nau|please|again|also|and|too|now|for|me|here)$/;
/** With these words the question itself begins. */
const opening = /^(what|which|when|where|why|who|show|tell|give|compare|list|i|we|please|and|so)$/;

const smalltalk: Tagger = {
  words: talk.words.filter((word) => word.length > 4),

  tag(q) {
    const { tokens } = q;
    const spans = [];
    const complete = new Map<number, boolean>();
    let isStart = true;
    for (let at = 0; at < tokens.length;) {
      isStart ||= breaks(tokens[at]?.gap ?? '');
      const phrase = talk.find(q, at, ({ end, meaning: { act, isClear } }) => {
        // "Thank you" may follow a question without a comma, and "good morning" may not.
        if (!isStart && !(isClear && act !== 'greeting')) return false;
        if (act === 'capabilities') return isLast(q, end);
        // "Oil production rose in June. Why?" is a whole question.
        if (act === 'followup')
          return [...tokens.slice(0, at), ...tokens.slice(end)].every(({ text }) =>
            address.test(text),
          );
        return isClear || isComplete(q, end, complete);
      });
      if (!phrase) {
        const { text } = tokens[at] ?? { text: '' };
        isStart = isStart && address.test(text);
        at++;
        continue;
      }
      const { act } = phrase.meaning;
      spans.push(spanOf(q, 'smalltalk', range(at, phrase.end), { act }, { optional: true }));
      at = phrase.end;
    }
    return spans;
  },

  // "Today" in "how are you today" is no date, and "how" in "how far" asks nothing.
  settle: (own, rival) =>
    (rival.type === 'period' && rival.value.form === 'unread') ||
    (rival.type === 'question' && rival.tokens.every((at) => own.tokens.includes(at)))
      ? 'own'
      : undefined,
};
export default smalltalk;

/** The message or its part ends here, or goes on with "sir" or with the question itself. */
function isComplete(q: Question, from: number, known: Map<number, boolean>): boolean {
  const { tokens } = q;
  let at = from;
  const isEnd = () => at >= tokens.length || breaks(tokens[at]?.gap ?? '');
  while (!isEnd() && address.test(tokens[at]?.text ?? '')) at++;
  if (isEnd() || opening.test(tokens[at]?.text ?? '')) return true;
  // "Ok no wahala", "how far how body".
  const next =
    known.get(at) ?? talk.find(q, at, ({ end }) => isComplete(q, end, known)) !== undefined;
  known.set(at, next);
  return next;
}

/** Nothing but an address follows: "what can you do for me, sir". */
function isLast({ tokens }: Question, from: number): boolean {
  let at = from;
  while (at < tokens.length && !/[.;?!]/.test(tokens[at]?.gap ?? '')) {
    if (!address.test(tokens[at]?.text ?? '')) return false;
    at++;
  }
  return true;
}
