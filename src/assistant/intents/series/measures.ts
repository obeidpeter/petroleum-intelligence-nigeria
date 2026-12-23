import type { SiteData } from '../../../shared/types.ts';
import { daysInMonth } from '../../../shared/periods.ts';

type Base = 'combined' | 'crude' | 'gas' | 'domestic';
export type Measure = Base | 'condensate' | 'crude-share' | 'condensate-share' | 'domestic-share';

/** Compound names are single measures, except when the question splits them. */
export function measuresIn(question: string): Measure[] {
  const ids = new Set<Measure>();
  const q = question.replace(/\b(?:oil and gas|oil & gas) (?:sector|industry)\b/g, '');
  const share =
    /\b(?:share|proportion|fraction|percent(?:age)?|portion|ratio)\b|%/.test(q) &&
    !/\b(?:chang\w*|increas\w*|decreas\w*|growth|declin\w*|drop\w*|rise|fall|higher|lower|grew|fell|rose)\b/.test(
      q,
    );
  const oil =
    /\b(?:oil|crude|condensates?|liquids|combined (?:output|production)|barrels?|[km]?b\/d)\b/.test(
      q,
    );
  if (oil) {
    const crude = /\bcrude\b/.test(q);
    const condensate = /\bcondensates?\b/.test(q);
    const separate =
      /\b(?:separate\w*|break ?down|split|components?|difference|gap|versus|vs|each|respectively|compare)\b/.test(
        q,
      );
    const combined = /\b(?:combined|liquids|including condensates?)\b/.test(q);
    const compound =
      /\b(?:crude(?: oil)?|oil) (?:and|plus|with|\+|&|including) condensates?\b/.test(q);
    const noCondensate = /\b(?:without|excluding|exclude|minus) (?:the )?condensates?\b/.test(q);
    if (share && (condensate || crude)) {
      ids.add(
        crude && (!condensate || /crude(?: oil)? only|(?:is|was|by|of) crude(?: oil)?\b/.test(q))
          ? 'crude-share'
          : 'condensate-share',
      );
    } else if (noCondensate) ids.add('crude');
    else if (
      condensate &&
      crude &&
      ((separate && !/\bcrude(?: oil)? and condensates? (?:in|for|between|from)\b/.test(q)) ||
        !compound) &&
      !combined &&
      !/\boil and condensates?\b/.test(q)
    ) {
      ids.add('crude');
      ids.add('condensate');
    } else {
      const other = q.replace(
        /\b(?:crude(?: oil)?|oil) (?:and|plus|with|\+|&|including) condensates?\b/g,
        '',
      );
      if (combined || compound || (!condensate && !crude)) ids.add('combined');
      if (/\bcrude\b/.test(other)) ids.add('crude');
      if (/\bcondensates?\b/.test(other)) ids.add('condensate');
    }
  }
  const local =
    /\b(?:domestic(?:ally)?|local(?:ly)?|inside nigeria|at home|gas sales|sales of gas)\b/.test(q);
  const gross =
    /\b(?:gross|gas (?:produc\w*|output)|production of gas|gas .{0,16}produce[ds]?)\b/.test(q);
  if (/\b(?:gas|mmscf|bscf|domestic sales|domestic share)\b/.test(q)) {
    if (local && (share || /\b(?:domestic (?:gas )?share|share of gas)\b/.test(q))) {
      if (/\b(?:both|plus|also|alongside)\b/.test(q)) {
        ids.add('gas');
        ids.add('domestic');
      }
      ids.add('domestic-share');
    } else {
      if (!local || (gross && !/\bdomestic gas produc/.test(q))) ids.add('gas');
      if (local) ids.add('domestic');
    }
  }
  return [...ids];
}

export interface Reading {
  period: string;
  value: number;
  status: string;
  sources: string[];
  // Used to pool shares over multiple months. Never add percentages.
  numerator?: number;
  denominator?: number;
}
export interface Metric {
  id: Measure;
  name: string;
  method: string;
  unit: string;
  sources: string[];
  rows: Reading[];
}

const definitions: Record<string, { name: string; a: Measure; b: Base; method: string }> = {
  condensate: {
    name: 'Condensate',
    a: 'combined',
    b: 'crude',
    method: 'Combined liquids minus crude oil, using the same month.',
  },
  'crude-share': {
    name: 'Crude share of liquids',
    a: 'crude',
    b: 'combined',
    method: 'Crude oil divided by combined oil and condensate, as a percentage.',
  },
  'condensate-share': {
    name: 'Condensate share of liquids',
    a: 'condensate',
    b: 'combined',
    method: 'Combined liquids less crude oil, divided by combined liquids, as a percentage.',
  },
  'domestic-share': {
    name: 'Domestic sales as a share of gross gas',
    a: 'domestic',
    b: 'gas',
    method: 'Domestic gas sales divided by gross gas production, as a percentage.',
  },
};

/** Derive each observation only from matched months and compatible units.
 * A missing input or zero denominator can never turn into a zero share. */
export function buildMetric(data: SiteData, id: Measure): Metric | undefined {
  const recipe = definitions[id];
  if (!recipe) {
    const base = data.series.find(
      (row) => row.id === id && row.geography === 'NG' && row.frequency === 'monthly',
    );
    if (!base || base.unit !== (id === 'gas' || id === 'domestic' ? 'MMSCF' : 'kb/d')) return;
    const releases = new Map(data.releases.map((r) => [r.id, r.source]));
    return {
      id,
      name: base.name,
      unit: base.unit,
      sources: [base.source],
      method: base.description,
      rows: base.observations.flatMap(({ period, value, status, release }) =>
        value === null
          ? []
          : [{ period, value, status, sources: [releases.get(release ?? '') ?? base.source] }],
      ),
    };
  }
  const left = buildMetric(data, recipe.a);
  const right = buildMetric(data, recipe.b);
  if (!left || !right || left.unit !== right.unit) return;
  const lookup = new Map(right.rows.map((row) => [row.period, row]));
  const share = id.endsWith('-share');
  const rows: Reading[] = [];
  for (const row of left.rows) {
    const other = lookup.get(row.period);
    if (!other || (share && !other.value)) continue;
    const status = [row.status, other.status].some((s) => s.includes('provisional'))
      ? 'provisional'
      : [row.status, other.status].some((s) => s.includes('revised'))
        ? 'revised'
        : 'reported';
    const weight = left.unit === 'kb/d' ? daysInMonth(row.period) : 1;
    rows.push({
      period: row.period,
      status: 'calculated from ' + status + ' data',
      sources: [...new Set([...row.sources, ...other.sources])],
      value: share ? (row.value / other.value) * 100 : row.value - other.value,
      ...(share ? { numerator: row.value * weight, denominator: other.value * weight } : {}),
    });
  }
  return {
    id,
    name: recipe.name,
    method: recipe.method,
    unit: share ? '%' : left.unit,
    sources: [...new Set([...left.sources, ...right.sources])],
    rows,
  };
}

export const daily = (q: string) =>
  /\b(?:daily|per day|a day|each day|every day|per diem)\b|\/d(?:ay)?\b|\b(?:mbpd|bpd)\b/.test(q);

/** Display conversions are applied before ranking or comparing. */
export function convert(metric: Metric, q: string): Metric {
  const { unit, rows } = metric;
  let format = unit,
    note = '';
  let factor = 1;
  let perDay = false;
  if (unit === 'MMSCF') {
    if (/\b(?:bscf|billion|bcf)\b/.test(q)) {
      factor = 0.001;
      format = 'Bscf';
      note = 'Divide MMSCF by 1,000 for Bscf.';
    }
    if (daily(q)) {
      perDay = true;
      format += '/d';
      note += ' Daily averages divide the monthly volume by the calendar days in that month.';
    }
  } else if (unit === 'kb/d' && daily(q)) {
    if (/\b(?:million|m\s?b\/d|mbpd)\b/.test(q)) {
      factor = 0.001;
      format = 'million barrels per day';
      note = 'Divide kb/d by 1,000 for million barrels per day.';
    } else if (/\b(?:barrels?|b\/d|bpd)\b/.test(q) && !/\bthousand barrels?\b/.test(q)) {
      factor = 1000;
      format = 'barrels per day';
      note = 'Multiply kb/d by 1,000 for barrels per day.';
    }
  }
  if (format === unit) return metric;
  return {
    ...metric,
    unit: format,
    method: metric.method + ' ' + note.trim(),
    rows: rows.map((row) => ({
      ...row,
      value: (row.value * factor) / (perDay ? daysInMonth(row.period) : 1),
      status: 'converted from ' + row.status + ' data',
    })),
  };
}
