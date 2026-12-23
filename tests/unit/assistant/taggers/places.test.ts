import assert from 'node:assert/strict';
import test from 'node:test';
import { tagged } from '../../../fixtures/assistant.ts';

const places = (text: string) =>
  tagged(text, 'place').map(({ value }) => `${value.kind}/${value.id}`);
const check = (cases: Record<string, string[]>) => {
  for (const [text, expected] of Object.entries(cases))
    assert.deepEqual(places(text), expected, text);
};

test('states, zones, regions and other countries are told apart', () => {
  check({
    'oil in Rivers': ['state/rivers'],
    'oil in Rivers State in June': ['state/rivers'],
    'oil in akwa ibom': ['state/akwa-ibom'],
    'oil in the South-South': ['zone/south-south'],
    'oil in the south south zone': ['zone/south-south'],
    'oil in the Niger Delta': ['region/niger-delta'],
    'oil in Ghana and in the UK': ['country/ghana', 'country/united-kingdom'],
    'oil in the United Arab Emirates': ['country/uae'],
    'oil in Nigeria': [],
    'oil production in June': [],
  });
  const [delta] = tagged('oil in the Niger Delta', 'place');
  assert.equal(delta?.surface, 'Niger Delta');
  assert.equal(delta?.value.states.length, 9);
  const [zone] = tagged('oil in the south south', 'place');
  assert.ok(zone?.value.states.includes('rivers'));
});

test('a state with the name of an ordinary word needs a sign that it is one', () => {
  check({
    'oil in delta': ['state/delta'],
    'oil production, Delta': ['state/delta'],
    'delta state oil': ['state/delta'],
    'what is the delta between June and July': [],
    'oil from rivers': ['state/rivers'],
    'do rivers carry oil': [],
  });
});

test('"US" is a country, and "us" is not', () => {
  const america = ['country/united-states'];
  check({
    'How much oil does the US produce?': america,
    'What is oil production in the US?': america,
    'US crude oil production in June': america,
    'U.S. crude oil production in June': america,
    'oil production in the us': america,
    'oil in us': america,
    'oil in America': america,
    'tell us about oil': [],
    'give us the oil production': [],
    'TELL US ABOUT OIL': [],
  });
});
