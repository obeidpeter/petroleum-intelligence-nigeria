// Greetings, thanks and questions about the assistant itself. The list was written before the
// tagger. Each line has a message, and after "=>" what is said in it. "-" means that the words belong
// to a question.
import assert from 'node:assert/strict';
import test from 'node:test';
import { answer } from '../../../../src/assistant/index.ts';
import { largeData, tagged, today } from '../../../fixtures/assistant.ts';

const read = (text: string) =>
  tagged(text, 'smalltalk')
    .map(({ value, surface }) => `${value.act} <${surface.toLowerCase()}>`)
    .join('; ') || '-';

function check(list: string) {
  const lines = list.split('\n').filter((line) => line.trim());
  const wrong = lines.flatMap((line) => {
    const [text = '', expected = ''] = line.split('=>').map((part) => part.trim());
    const found = read(text);
    return found === expected ? [] : [`${text}\n    expected ${expected}\n    found    ${found}`];
  });
  assert.deepEqual(wrong, [], `${wrong.length} lines`);
}

test('greetings', () => {
  check(`
    hello => greeting <hello>
    Hi there! => greeting <hi there>
    Good morning => greeting <good morning>
    good afternoon sir => greeting <good afternoon>
    morning o => greeting <morning>
    how far => greeting <how far>
    How far, wetin be oil production? => greeting <how far>
    how far my guy => greeting <how far>
    how body => greeting <how body>
    how you dey => greeting <how you dey>
    how una dey o => greeting <how una dey>
    How are you doing today? => greeting <how are you doing today>
    wetin dey happen => greeting <wetin dey happen>
    wetin dey sup => greeting <wetin dey sup>
    what's up => greeting <what's up>
    bawo ni => greeting <bawo ni>
    ẹ káàárọ̀ => greeting <ẹ káàárọ̀>
    sannu => greeting <sannu>
    ina kwana => greeting <ina kwana>
    kedu => greeting <kedu>
    ndewo => greeting <ndewo>
    Hello, how far? What was oil production in June? => greeting <hello>; greeting <how far>
  `);
});

test('thanks and farewells', () => {
  check(`
    Thanks => thanks <thanks>
    thank you very much => thanks <thank you very much>
    thanks a lot! => thanks <thanks a lot>
    many thanks => thanks <many thanks>
    Oil production in June, thanks => thanks <thanks>
    you do well => thanks <you do well>
    you don try => thanks <you don try>
    well done => thanks <well done>
    God bless you => thanks <god bless you>
    I appreciate => thanks <i appreciate>
    e se => thanks <e se>
    nagode => thanks <nagode>
    daalu => thanks <daalu>
    imela => thanks <imela>
    bye => farewell <bye>
    goodbye => farewell <goodbye>
    bye bye => farewell <bye bye>
    see you later => farewell <see you later>
    good night => farewell <good night>
    o dabo => farewell <o dabo>
    sai anjima => farewell <sai anjima>
    that is all, thank you => farewell <that is all>; thanks <thank you>
  `);
});

test('what the assistant can do', () => {
  check(`
    What can you do? => capabilities <what can you do>
    wetin you fit do? => capabilities <wetin you fit do>
    How far, wetin you fit do for me? => greeting <how far>; capabilities <wetin you fit do for me>
    wetin you sabi => capabilities <wetin you sabi>
    what can I ask you => capabilities <what can i ask you>
    which questions can I ask here => capabilities <which questions can i ask here>
    How can you help me? => capabilities <how can you help me>
    what do you know => capabilities <what do you know>
    who are you => capabilities <who are you>
    are you a robot? => capabilities <are you a robot>
    are you a real person => capabilities <are you a real person>
    tell me about yourself => capabilities <tell me about yourself>
    how does this work => capabilities <how does this work>
    how do I use this => capabilities <how do i use this>
    help => capabilities <help>
    I need help => capabilities <i need help>
    give me some example questions => capabilities <give me some example questions>
    menu => capabilities <menu>
  `);
});

test('words that only acknowledge', () => {
  check(`
    ok => courtesy <ok>
    okay, no problem => courtesy <okay>; courtesy <no problem>
    no wahala => courtesy <no wahala>
    sorry => courtesy <sorry>
    I see => courtesy <i see>
    alright, what was oil production in June => courtesy <alright>
    great! => courtesy <great>
    abeg => courtesy <abeg>
  `);
});

test('the same words inside a question are no small talk', () => {
  check(`
    how far below the average was crude in June => -
    How far is Bonny from Lagos? => -
    how you dey calculate average => -
    what can you do about gas flaring => -
    what do you know about Bonga => -
    who are you regulated by => -
    how does this work permit help me => -
    how can you help me get a gas licence => -
    what can I ask NUPRC for => -
    help me with crude oil production => -
    I need help to get a licence => -
    what's up with oil production => -
    morning oil production figures => -
    later in 2026 => -
    see you at the depot => -
    is it well done => -
    I see wrong number for ur site => -
    good price for petrol => -
    a great month for oil production => -
    Thank Shell => -
    what are you => capabilities <what are you>
    what are your sources => -
  `);
});

test('small talk never changes the answer to the question beside it', () => {
  const ask = (text: string) => answer(largeData, text, { now: today });
  const plain = ask('What was crude oil production in June 2026?');
  assert.equal(plain.kind, 'answer');
  for (const text of [
    'Hello! What was crude oil production in June 2026?',
    'How far? What was crude oil production in June 2026',
    'how body, what was crude oil production in June 2026?',
    'What was crude oil production in June 2026? Thank you very much, God bless you',
    'Good morning. How are you? What was crude oil production in June 2026? Bye!',
    'Alright, what was crude oil production in June 2026? no wahala',
  ])
    assert.deepEqual(ask(text).title, plain.title, text);
  // Nothing but small talk gets help.
  for (const text of [
    'how far',
    'Good morning sir',
    'thank you, bye bye',
    'how body?',
    'ok no wahala',
  ])
    assert.equal(ask(text).kind, 'help', text);
  assert.equal(ask('How far is crude oil production below the target').kind, 'not_covered');
});
