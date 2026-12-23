// A small made-up dataset. The figures are round so that expected results are easy to check.
import type { Data } from '../../src/data/load.ts';
import type { Metric, Observation, Source } from '../../src/shared/types.ts';

const source = (title: string): Source => ({
  title,
  publisher: 'Test publisher',
  url: 'https://publisher.example/' + title.toLowerCase().replaceAll(' ', '-'),
  published: '1 April 2025',
  period: 'January to March 2025',
  geography: 'Nigeria, national',
  units: 'Test units',
  method: 'Test method.',
  gaps: 'Test gaps.',
  reuse: 'Test reuse.',
  frequency: 'Monthly',
});

/** One value per month from January 2025. Null means missing. */
const metric = (name: string, unit: string, key: string, values: (number | null)[]): Metric => ({
  name,
  unit,
  source: key,
  description: `${name} for tests.`,
  geography: 'Nigeria',
  rows: values.map((value, index): Observation => ({
    period: `2025-${String(index + 1).padStart(2, '0')}`,
    value,
    status: value === null ? 'missing' : 'reported',
  })),
});

/** Valid data. Every call returns a new copy, so a test may change it. */
export const makeData = (): Data => ({
  dataset: {
    checkedOn: '2025-04-02',
    metrics: {
      combined: metric('Oil and condensate', 'kb/d', 'oil', [1000, 1100, null]),
      crude: metric('Crude oil only', 'kb/d', 'oil', [900, 950, null]),
      domestic: metric('Domestic gas sales', 'MMSCF', 'gas', [50, 40, 60]),
      gas: metric('Gross gas production', 'MMSCF', 'gas', [200, 210, 220]),
    },
    stateNames: ['Rivers'],
    glossary: [
      { term: 'MMSCF', keywords: ['mmscf'], definition: 'A gas volume.', sources: ['gas'] },
    ],
    reconciliation: 'The two reports agree.',
    sources: { oil: source('Oil report'), gas: source('Gas report') },
    founders: {
      estimate_as_of: '2025-04-01',
      estimate_method: 'Test estimate.',
      sources: {
        registry: {
          title: 'Registry',
          url: 'https://registry.example/',
          date: '2025',
          coverage: 'Test coverage.',
          caveat: 'Test caveat.',
        },
      },
      routes: ['one', 'two', 'three'].map((id) => ({
        id,
        name: `Route ${id}`,
        capital: 'Lower capital',
        promise: 'Test promise.',
        startup_ngn: [1_000_000, 2_000_000],
        working_capital_ngn: [500_000, 900_000],
        startup_items_m_ngn: [['Everything', 1, 2]],
        working_capital_basis: 'Test basis.',
        target_customers: 'Test customers.',
        equipment_and_partners: 'Test equipment.',
        regulation: 'Test regulation.',
        safety: 'Test safety.',
        validation: 'Test validation.',
        launch: 'Test launch.',
        first_customer: 'Test first customer.',
        intelligence_link: 'Test link.',
        source_ids: ['registry'],
        cost_basis_note: 'Test note.',
      })),
    },
    gis: {
      checkedOn: '2025-04-02',
      boundary: {
        name: 'Test boundaries',
        publisher: 'Test publisher',
        vintage: '2022',
        release: '2025-01-01',
        unitCount: 1,
        boundaryId: 'TEST',
        license: 'CC BY 4.0',
        licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
        url: 'https://boundaries.example/',
        sourceDownload: 'https://boundaries.example/file',
        localFile: 'nga-adm1-pilot.geojson',
        adaptations: 'None.',
        credit: 'Test credit.',
      },
      coverage: 'Test coverage.',
      layers: [{ id: 'terminal', label: 'Terminals' }],
      assets: [
        {
          id: 'alpha',
          name: 'Alpha terminal',
          layer: 'terminal',
          sector: 'Downstream',
          geography: 'Rivers coast',
          states: ['Rivers'],
          precision: 'Approximate locality',
          point: [7, 4.5],
          description: 'A test terminal.',
          sourcePeriod: '2025',
          sourceDate: null,
          sourceName: 'Operator',
          url: 'https://operator.example/alpha',
        },
      ],
    },
  },
  boundaries: {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: 'Rivers' },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [6, 4],
              [8, 4],
              [8, 6],
              [6, 4],
            ],
          ],
        },
      },
    ],
  },
});
