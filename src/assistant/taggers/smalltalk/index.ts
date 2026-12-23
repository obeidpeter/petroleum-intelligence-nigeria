// Greetings, thanks and questions about the assistant itself, in English, Pidgin, Yoruba, Hausa and
// Igbo. Many of the phrases also start a real question: "how far" greets, and "how far below the
// average" does not. So a phrase counts only where it is a complete part of the message.
import type { Question, SmalltalkValue, Tagger } from '../../contract.ts';
import { breaks, phraseList } from '../phrases.ts';
import { range, spanOf } from '../span.ts';

interface Talk {
  act: SmalltalkValue['act'];
  /** The words are small talk whatever follows them: "hello", "thank you". */
  isClear?: true;
}

// The words of a question arrive in plain letters, and with "wetin" read as "what", "dey" as "is",
// "una" as "your" and "abeg" as "please".
const talk = phraseList<Talk>([
  ['hello|hi|hey there?', { act: 'greeting', isClear: true }],
  ['good morning|afternoon|evening|day', { act: 'greeting', isClear: true }],
  ['morning|afternoon|evening|greetings|howdy|yo', { act: 'greeting' }],
  ['how far', { act: 'greeting' }],
  ['how body|market|family|work|things|now', { act: 'greeting' }],
  ['how you|your is|are|do|doing? today?', { act: 'greeting' }],
  ['how are you|your|things doing? today?', { act: 'greeting' }],
  ['how is it going', { act: 'greeting' }],
  ['how is everything|work|life|your day', { act: 'greeting' }],
  ['how do you do', { act: 'greeting' }],
  ['what is up|sup|happen|happening', { act: 'greeting' }],
  ['whats up|sup', { act: 'greeting' }],
  ['sup|wassup', { act: 'greeting' }],
  ['nice to meet you', { act: 'greeting' }],
  ['bawo ni', { act: 'greeting', isClear: true }],
  ['e ku? kaaro|kaaaro|kaasan|kaaasan|kaale|kaabo|irole|osan', { act: 'greeting', isClear: true }],
  ['ekaaro|ekaasan|ekaale|kaabo', { act: 'greeting', isClear: true }],
  ['sannu da? zuwa?', { act: 'greeting', isClear: true }],
  ['ina kwana|wuni|yini', { act: 'greeting', isClear: true }],
  ['barka da? safiya|rana|yamma', { act: 'greeting', isClear: true }],
  ['salamu|salam alaikum|aleikum', { act: 'greeting', isClear: true }],
  ['kedu|ndewo|nnoo|nno', { act: 'greeting', isClear: true }],
  ['ututu oma', { act: 'greeting', isClear: true }],

  ['thanks', { act: 'thanks', isClear: true }],
  ['thanks so? very? much|plenty', { act: 'thanks', isClear: true }],
  ['thanks a? lot|bunch|million', { act: 'thanks', isClear: true }],
  ['thanks for your|the? help|time|answer|information', { act: 'thanks', isClear: true }],
  ['thank you so? very? much?', { act: 'thanks', isClear: true }],
  ['thank you for your|the? help|time|answer|information', { act: 'thanks', isClear: true }],
  ['many thanks', { act: 'thanks', isClear: true }],
  ['i|we really? appreciate it?', { act: 'thanks' }],
  ['much appreciated', { act: 'thanks' }],
  ['god bless you?', { act: 'thanks', isClear: true }],
  ['you do well|good|great', { act: 'thanks' }],
  ['you don try', { act: 'thanks' }],
  ['you too? try', { act: 'thanks' }],
  ['well done', { act: 'thanks' }],
  ['good|nice|great job|work', { act: 'thanks' }],
  ['e se gan?', { act: 'thanks' }],
  ['ese gan?', { act: 'thanks' }],
  ['na gode sosai?', { act: 'thanks' }],
  ['nagode|daalu|dalu|imela|modupe', { act: 'thanks', isClear: true }],

  ['bye|goodbye bye?', { act: 'farewell', isClear: true }],
  ['bye for now', { act: 'farewell', isClear: true }],
  ['good night|bye', { act: 'farewell', isClear: true }],
  ['see you later|soon|tomorrow|around?', { act: 'farewell' }],
  ['talk to you later|soon', { act: 'farewell' }],
  ['have a good|nice|great day|night|evening|weekend', { act: 'farewell' }],
  ['take care|later|laters', { act: 'farewell' }],
  ['that is|be all for? now?', { act: 'farewell' }],
  ['o dabo', { act: 'farewell', isClear: true }],
  ['odabo', { act: 'farewell', isClear: true }],
  ['sai anjima|gobe|wata rana?', { act: 'farewell', isClear: true }],
  ['ka? odi|omesia', { act: 'farewell' }],

  ['ok|okay|alright|oya', { act: 'courtesy' }],
  ['all right', { act: 'courtesy' }],
  ['no problem|problems|wahala|worries|vex|shaking', { act: 'courtesy' }],
  ['sorry|please', { act: 'courtesy' }],
  ['excuse me', { act: 'courtesy' }],
  ['i am sorry', { act: 'courtesy' }],
  ['i see|understand', { act: 'courtesy' }],
  ['got it', { act: 'courtesy' }],
  ['never mind', { act: 'courtesy' }],
  [
    'great|nice|cool|fine|perfect|awesome|wonderful|excellent|understood|noted',
    { act: 'courtesy' },
  ],
  ['very? good|correct', { act: 'courtesy' }],
  ['you are welcome', { act: 'courtesy' }],
  ['lol|haha|hahaha', { act: 'courtesy' }],

  ['what can|could you do|answer|help', { act: 'capabilities' }],
  ['what can|could you do|help|assist for|me with?', { act: 'capabilities' }],
  ['what can|could you do for me', { act: 'capabilities' }],
  ['what else? can you tell me', { act: 'capabilities' }],
  ['what you can|fit do|answer|tell for? me?', { act: 'capabilities' }],
  ['what can|fit you do', { act: 'capabilities' }],
  ['what you sabi do?', { act: 'capabilities' }],
  ['what do you do|know|cover|offer', { act: 'capabilities' }],
  ['what is your name|job|work|purpose', { act: 'capabilities' }],
  ['what|who are|is you', { act: 'capabilities' }],
  ['what else? can|may|should|fit i|we ask you? here?', { act: 'capabilities' }],
  ['what i|we can|fit ask you? here?', { act: 'capabilities' }],
  [
    'what|which kind|type|sort? of? questions can|may|should|fit i|we ask you? here?',
    { act: 'capabilities' },
  ],
  ['what|which questions can|do you answer|understand', { act: 'capabilities' }],
  ['how can|could|do|will|fit you help me|us?', { act: 'capabilities' }],
  ['how do|can|should i|we use this|it|you', { act: 'capabilities' }],
  [
    'how do|can|should i|we use this|the site|website|assistant|tool|chatbot|bot|app',
    { act: 'capabilities' },
  ],
  ['how does|do this|it|you work', { act: 'capabilities' }],
  [
    'are|is you a|an? ai? robot|bot|chatbot|machine|computer|ai|human|person|assistant',
    { act: 'capabilities' },
  ],
  ['are|is you a? real human|person', { act: 'capabilities' }],
  ['are|is you real|human|chatgpt|there', { act: 'capabilities' }],
  ['who made|built|created|owns|runs you|this', { act: 'capabilities' }],
  ['who am i talking|chatting to|with', { act: 'capabilities' }],
  ['tell me about you|yourself', { act: 'capabilities' }],
  ['introduce yourself', { act: 'capabilities' }],
  ['i|we need|want? some? help', { act: 'capabilities' }],
  ['help me|us?', { act: 'capabilities' }],
  ['can|could|will you help me|us?', { act: 'capabilities' }],
  ['give|show me|us some? example|examples|sample questions?', { act: 'capabilities' }],
  ['example|examples|sample questions?', { act: 'capabilities' }],
  ['menu|commands|options|instructions', { act: 'capabilities' }],
]);

/** How a person is spoken to, after a greeting. */
const address =
  /^(sir|madam|ma|sirs|chairman|boss|oga|dear|friend|friends|bro|bros|brother|sister|sis|guy|guys|my|man|team|everyone|all|there|o|oh|ooo|sha|jare|na|nau|please|again|also|and|too|now|for|me|here)$/;
/** With these words the question itself begins. */
const opening = /^(what|which|when|where|why|who|show|tell|give|compare|list|i|we|please|and|so)$/;

const smalltalk: Tagger = {
  words: talk.words.filter((word) => word.length > 4),

  tag(question) {
    const { tokens } = question;
    const spans = [];
    const complete = new Map<number, boolean>();
    let isStart = true;
    for (let at = 0; at < tokens.length;) {
      isStart ||= breaks(tokens[at]?.gap ?? '');
      const phrase = talk.find(question, at, ({ end, meaning: { act, isClear } }) => {
        // "Thank you" may follow a question without a comma, and "good morning" may not.
        if (!isStart && !(isClear && act !== 'greeting')) return false;
        if (act === 'capabilities') return isLast(question, end);
        return isClear || isComplete(question, end, complete);
      });
      if (!phrase) {
        const { text } = tokens[at] ?? { text: '' };
        isStart = isStart && address.test(text);
        at++;
        continue;
      }
      const { act } = phrase.meaning;
      spans.push(spanOf(question, 'smalltalk', range(at, phrase.end), { act }, { optional: true }));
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
function isComplete(question: Question, from: number, known: Map<number, boolean>): boolean {
  const { tokens } = question;
  let at = from;
  const isEnd = () => at >= tokens.length || breaks(tokens[at]?.gap ?? '');
  while (!isEnd() && address.test(tokens[at]?.text ?? '')) at++;
  if (isEnd() || opening.test(tokens[at]?.text ?? '')) return true;
  // "Ok no wahala", "how far how body".
  const next =
    known.get(at) ??
    talk.find(question, at, ({ end }) => isComplete(question, end, known)) !== undefined;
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
