import assert from 'node:assert/strict';
import test from 'node:test';
import { placesIn } from '../../../src/web/lib/law-places.ts';

test('each section that a locator names is found by its number', () => {
  const cases: [locator: string, places: string[]][] = [
    ['Section 104(1) and (3)', ['section 104']],
    ['Sections 72(1) and 77(2)', ['section 72', 'section 77']],
    ['Sections 10, 32 and 104(1)(b)', ['section 10', 'section 32', 'section 104']],
    ['Regulations 125 to 127', ['regulation 125', 'regulation 126', 'regulation 127']],
    ['Section 318, "effective date"', ['section 318']],
    ['Seventh Schedule, paragraph 6(2)(d)', ['seventh schedule, paragraph 6']],
    [
      'Regulation 3(2) and (4); Schedule, items 30 and 38',
      ['regulation 3', 'schedule, item 30', 'schedule, item 38'],
    ],
    // Numbers with a point, as in the guidelines of the licensing round.
    [
      'Schedule A, items 2.4 to 2.6; paragraph 17.2(i)',
      ['schedule a, item 2.4', 'schedule a, item 2.5', 'schedule a, item 2.6', 'paragraph 17.2'],
    ],
    // The same place twice counts once.
    ['Section 5(1); section 5(4)', ['section 5']],
    // No numbers, no place.
    ['Commencement note', []],
    ['', []],
  ];
  for (const [locator, places] of cases) assert.deepEqual(placesIn(locator), places, locator);
});

test('a range that ends in another part holds everything between', () => {
  const places = placesIn('Schedule A, items 3.2 to 4');
  assert.equal(places[0], 'schedule a, item 3.2');
  assert.ok(places.includes('schedule a, item 3.4'));
  assert.equal(places.at(-1), 'schedule a, item 4');
  assert.ok(!places.includes('schedule a, item 3.1'));
});
