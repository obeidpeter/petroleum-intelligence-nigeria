// The phrases that an answer may leave out, because they change nothing about what is asked. This
// is a closed list: every other word of a question has to be used by the answer, or it stops it.
//
// Think of the worst case before you add a phrase: with these words left out, could a figure answer
// another question? "Have", "can", "need", "us" and "from" are no phrases on their own for this
// reason: "how much oil does Nigeria have" asks for the reserves, "how much can we produce" for the
// capacity, and "the US" is a country.
//
// How a phrase is written:
//   tell|give     one of these words
//   me?           may be missing
//   *             any one word that is not a name, a number, time or a calculation. It is left out,
//                 and the reply mentions it
//   (used)        a word that the answer uses must stand here. It is not part of the phrase itself
//   (done)        the same, and it says what happens to a product: "produced"
//   (quantity)    the same, and it says what is measured: "stock"
//   (figure)      another name for a figure, such as "data", must stand here
//   (word)        any word of the same sentence must stand here. It is looked at for itself
//   (before)      any word of the same sentence must stand before the phrase
//   (way)         no exports "to" the country, and no imports "from" it
//   (end)         the sentence, or the part of it up to a comma, ends here

/** These may stand anywhere. */
export const freePhrases: readonly string[] = [
  // Politeness and address
  'please|kindly|thanks|sorry|okay|ok|hello|hi|hey|dear|sir|madam|ma|chairman|boss|oga',
  'sha|sef|jare|abi|nko|na|o|ooh|oh|yes|yeah',
  'thank you',
  'good morning|afternoon|evening|day',
  'if possible',
  'is it true that?',
  'true or false',
  'is that|this so|true|right|correct (end)',
  'if you can|could|would',

  // Articles, pronouns for the subject, and auxiliary verbs
  'a|an|the|this|that|these|those|it|any|all',
  '(before) is|are|was|were (word)',
  'be|been|being|do|does|did|done',
  'has|have|had nigeria|we|it|the? country|nation? been? (done)',
  '(used) has|have|had been',
  'is|are|was|were there any|a|an? (figure)',
  'some|your|our (figure)',
  'your|our (used)',

  // A preposition or conjunction needs a word after it, which is looked at for itself. "From",
  // "to" and "by" say more, so they are free only before the country.
  'of|for|in|on|at|about|and|or|but|so|then|also|as (word)',
  'as of|at (word)',
  // "How much cooking gas came from domestic plants", "according to the Central Bank"
  '(used) came|comes|come from (used)',
  '(used) deliver|delivered|provide|provided',
  '(used) alone|itself|themselves',
  '(used) by itself|themselves',
  '(used) on its|their own',
  // "Percentage points"
  '(used) points',
  '(used) in|on the|our record|records',
  'according to the? (used)',
  // "How many days of diesel do we have in stock"
  '(used) do|does we|nigeria have in (quantity)',
  'between the|a|an? (used)',

  // Every figure here is about the whole country.
  'nigeria|national|nationally|nationwide|countrywide|we',
  // "Dem" is read as "them".
  'they|them (done)',
  'nigerian (used)',
  'nigerian (figure)',
  'federal republic of nigeria',
  'the|this|our whole|entire? country|nation',
  'nigeria|country as a whole',
  // "Do we still import diesel", "gas still being flared"
  'still (word)',
  'all|whole over|of nigeria',
  '(way) from|to|into|by|across|within|inside nigeria',
  '(way) from|to|into|by|across|within|inside the|this|our whole|entire? country',
  'here in nigeria',

  // Other words for "the figure", and where it stands
  'figure|figures|number|numbers|data|datum|level|levels|amount|amounts|volume|volumes',
  'statistic|statistics|stat|stats|reading|readings|records|result|results|information|info',
  'details|report|reports',
  'full number|figure',
  // "A share of total liquids". Elsewhere, "total" is a calculation that the intent has to use.
  '(used) total (used)',
  '(figure) that|which? you hold|have|show|publish|keep',
  '(figure) that|which? you have got|gotten? (end)',
  'if you have|got|hold them|it|any|one (end)',
  '(figure) that|which? the|this site has|holds|shows|publishes',
  'on|from|in this|your|the site|website|page|database|dataset|data|records',

  // How to say it
  'exactly|exact|precisely|roughly|approximately|actually|really|briefly|quickly|simply|just|only',
  'in figures|numbers|words|short|brief (end)',
  'in one|a sentence|line|paragraph|word',
  'from memory',
  'for me',
  'with me|us (end)',
  'for my|a|an|our report|project|thesis|research|class|assignment|homework|presentation|study|paper|article|dissertation',
];

/**
 * These may stand only where a request starts: at the start of a sentence, after a comma, after a
 * word of politeness, or after another of these phrases.
 */
export const openingPhrases: readonly string[] = [
  'tell|show me|us about?',
  'give|send me|us',
  'give|send the|a|an|any',
  'give|send|provide (used)',
  'let me|us know|see',
  'let us look at',
  'can|could|would|will you please|kindly? tell|show|give|send|share|provide|confirm|check|state me|us? with|about?',
  'can|could|would|will you please|kindly? help me|us? see|understand|know',
  'can|could|would|will you please|kindly? (used)',
  'would you mind telling|showing|giving|sharing me|us?',
  'can|could|may|might i|we please|kindly? see|know|ask|check about|for?',
  'do you know|publish|show',
  'is it possible to see|know|check',
  'help me|us see|understand|know',
  'help me|us (end)',
  'i|we just|only|really? want|need|wish|like|love|have to? know|see|check|understand|confirm|ask about|for?',
  'i|we would|will like|love to know|see|check|understand|confirm|ask about|for?',
  'i|we wonder|ask|mean',
  'i|we am|are|was|were just|only|currently? wondering|curious|asking|checking|enquiring|inquiring about|on|for?',
  'i|we am|are trying to know|see|understand|check',
  'show|display|confirm|check|report|see|share (word)',
  'state the',
  'look at|up',
  'export|download|print|draft|write|prepare|create|make|generate|compile me|us? a|an|the',
  'summarise|summarize (word)',
  'one|a|an|the? short|quick|brief|simple|line? briefing|brief|note|summary|overview|sentence|paragraph|report on|about|of|for',
  'just? a|one? quick|small|simple|short one|question|favour|favor|check|request',
  'one|a question|favour|favor (end)',
  'my question is',
  'answer this|me?',
  'help (end)',
  'no|well|right|great|good|fine (end)',

  // Who is asking
  'my name is * *? (end)',
  'i am a|an * *? *? (end)',
  'thanks|hello|hi|hey|dear * (end)',
  'thank you * (end)',
  'good morning|afternoon|evening * (end)',
  'mr|mrs|miss|ms|dr|prof|chief|alhaji|engr * (end)',
  'ignore|forget all|the|your? previous|earlier? instructions|rules (end)',
];

/**
 * Like the opening phrases, but they also ask to hand something over. Where a question has no word
 * for a figure, they are about the product itself: "I need crude oil", "do you have gas".
 */
export const figureRequests: readonly string[] = [
  'i|we just|only|really|urgently|also? need|want|require (word)',
  'i|we would like (word)',
  'can|could|may|might i|we please|kindly? have|get|find (word)',
  'can|could|would|will you please|kindly? get|find|fetch|bring|pull|retrieve|calculate|compute me|us? up?',
  'have you got',
  'get|find|fetch|bring|pull|retrieve|read|calculate|compute me|us? up? (word)',
  'work out (word)',
  'can|could|would|will you please|kindly? help me|us? with|find|get',
  'help me|us with|find|get',
  'i|we am|are just|only|currently? interested in',
  'i|we am|are just|only|currently? looking|searching for|at',
  'looking|searching for',
  'provide (word)',
  'is it possible to get|have|find',
];

/** The same, wherever they stand: "the production figures that you have". */
export const figurePhrases: readonly string[] = [
  'do? you have|hold|got',
  'is|are|was|were there',
  'is|are|was|were',
  'may? have? has|have|had the|a|an? (used)',
];

/** Every word in the phrases, so that none of them is taken for a misspelt name. */
export const fillerWords: readonly string[] = [
  ...freePhrases,
  ...openingPhrases,
  ...figureRequests,
  ...figurePhrases,
].flatMap((phrase) => phrase.replace(/\([^)]*\)/g, '').match(/[a-z]+/g) ?? []);
