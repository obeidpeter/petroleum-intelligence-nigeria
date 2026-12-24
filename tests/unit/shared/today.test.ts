import assert from 'node:assert/strict';
import test from 'node:test';
import { dateInLagos } from '../../../src/shared/today.ts';

test('the day in Lagos changes an hour before the day in Greenwich', () => {
  const days = {
    '2026-12-23T00:00:00Z': '2026-12-23',
    '2026-12-23T22:59:59.999Z': '2026-12-23',
    '2026-12-23T23:00:00Z': '2026-12-24',
    '2026-12-31T23:30:00Z': '2027-01-01',
    // Nigeria has no summer time.
    '2026-07-01T22:30:00Z': '2026-07-01',
    '2026-07-01T23:30:00Z': '2026-07-02',
  };
  for (const [moment, day] of Object.entries(days))
    assert.equal(dateInLagos(new Date(moment)), day, moment);
});

test('it is the date that a clock in Lagos shows', () => {
  const clock = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', dateStyle: 'short' });
  for (let hour = 0; hour < 24 * 400; hour += 7) {
    const moment = new Date(Date.UTC(2026, 0, 1, hour, 30));
    assert.equal(dateInLagos(moment), clock.format(moment));
  }
});
