import assert from 'node:assert/strict';
import test from 'node:test';
import { findSingles } from '../../../src/data/checks/single.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { makeFiles } from '../../fixtures/data.ts';

const files = makeFiles();
const alpha = files['assets/alpha.json'] as Entity.Asset;
const [rivers] = files['states.json'] as Entity.State[];
const asset = (name: string, ...aliases: string[]): Entity.Asset => ({ ...alpha, name, aliases });
const singleIn = findSingles({
  states: [
    rivers!,
    { ...rivers!, name: 'Delta', boundaryName: 'Delta' },
    { ...rivers!, name: 'Anambra', boundaryName: 'Anambra' },
    { ...rivers!, name: 'Akwa Ibom', boundaryName: 'Akwa Ibom' },
  ],
  assets: [
    asset('Bonny Oil and Gas Terminal (BOGT)', 'Bonny Island'),
    asset('Dangote Petroleum Refinery', 'Dangote'),
    asset('Nigerian Refinery'),
    asset('West African Gas Pipeline'),
    asset('Obiafu–Obrikom gas plant'),
  ],
  blocks: [{ name: 'PPL 3012' } as Entity.Block],
});

test('a single state, asset, licence or company is found in any spelling', () => {
  for (const [text, name] of [
    ['Rivers', 'Rivers'],
    ['DELTA STATE', 'Delta'],
    ['Gas flared in Akwa Ibom', 'Akwa Ibom'],
    ['Bonny', 'Bonny Oil and Gas Terminal (BOGT)'],
    ['BONNY TERMINAL', 'Bonny Oil and Gas Terminal (BOGT)'],
    ['dangote-petrol', 'Dangote'],
    ['Obiafu/Obrikom', 'Obiafu–Obrikom gas plant'],
    ['ppl-3012', 'ppl-3012'],
    ['OML118', 'OML118'],
    ['Oil mining lease 118', 'Oil mining lease 118'],
    ['Seplat Energy Plc', 'Seplat Energy Plc'],
    ['Midwestern Limited', 'Midwestern Limited'],
  ] as const)
    assert.equal(singleIn(text), name, text);
});

test('national figures, regions and groups are not single', () => {
  for (const text of [
    'Crude oil and condensate',
    'Petrol from Nigerian refineries',
    'West African gas exports',
    'Niger Delta',
    'Anambra Basin',
    'Price of Bonny Light',
    'Five largest terminals',
    'Petroleum mining leases',
    'Limited data',
    'Gas plants',
    '2024',
  ])
    assert.equal(singleIn(text), undefined, text);
});
