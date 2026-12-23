import { formatDate } from '../shared/format.ts';
import { formatPeriod, monthNames } from '../shared/periods.ts';
import { reply, text, type Context } from './common.ts';
import type { AskResponse } from './contract.ts';

export function clarify(ctx: Context): AskResponse {
  const { q, data } = ctx;
  const when = q.match(
    /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?: 20\d\d)?\b/,
  );
  if (!when && !/compar|chang|produ|output|figure|difference|trend|sold|sales|month|year/.test(q))
    return reply(ctx, {
      kind: 'not_covered',
      intent: 'none',
      title: 'I could not identify a supported question',
      blocks: [
        text(
          'Try asking',
          'I can compare national oil and gas figures, find mapped assets, explain terms or describe the three business routes.',
        ),
      ],
      links: [{ label: 'Browse the source register', href: '#sources' }],
    });
  const change = /compar|chang|difference|increas|decreas/.test(q);
  return reply(ctx, {
    kind: 'clarify',
    intent: 'none',
    title: 'Which measure should I use?',
    blocks: [text('Choose a series', 'Each measure has its own unit and reporting period.')],
    options: data.series.map((s) => ({
      label: s.name,
      question:
        (change ? 'How did ' : 'What was ') +
        s.name +
        (change ? ' change' : '') +
        (when ? ' in ' + when[0] : '') +
        '?',
    })),
  });
}

export function reconciliation(ctx: Context) {
  const { q, data } = ctx;
  // This editorial note is scoped to one concrete source conflict. Match its recorded
  // unit conversion against the published rate and never use stale reconciliation text.
  const series = data.series.find((s) => s.id === 'combined');
  const row = series?.observations.find((r) => r.period === '2026-10');
  const quantity = row?.value == null ? '' : String(Math.round(row.value * 1000));
  const specific = !!quantity && q.replaceAll(',', '').includes(quantity);
  if (
    !specific &&
    !/conflicting|conflict between|inconsisten|discrepanc|different (?:figure|number)|misprint|wrong with|match the table|(?:october|oct)\b.*(?:should i use|correct)|typo|mismatch/.test(
      q,
    )
  )
    return;
  const otherMonth = monthNames.find(
    (name) =>
      name !== 'October' &&
      new RegExp('\\b' + name.slice(0, 3).toLowerCase() + '(?:[a-z]*)\\b').test(q),
  );
  const gas = /\bgas\b/.test(q);
  const year = q.match(/\b20\d{2}\b/)?.[0];
  if (
    !series ||
    !row ||
    row.value == null ||
    !data.site.notes.reconciliation.replaceAll(',', '').includes(quantity) ||
    gas ||
    otherMonth ||
    (year && year !== '2026') ||
    (!specific && !/\boct(?:ober)?\b/.test(q))
  ) {
    const scope = [
      otherMonth ?? (/\boct(?:ober)?\b/.test(q) ? 'October' : ''),
      year ?? (otherMonth ? data.site.checkedOn.slice(0, 4) : ''),
      gas ? 'gas' : 'oil',
    ]
      .filter(Boolean)
      .join(' ');
    return reply(ctx, {
      kind: 'not_covered',
      intent: 'reconciliation',
      title: 'No matching discrepancy on file',
      blocks: [
        text(
          'Scope',
          'There is no verified reconciliation for ' +
            scope +
            '. Please compare the original documents before claiming an error.',
        ),
      ],
      links: [{ label: 'Review sources', href: '#sources' }],
    });
  }
  return reply(ctx, {
    intent: 'reconciliation',
    operation: 'describe',
    measures: [series.id],
    periods: [row.period],
    title: 'How the oil figures were reconciled',
    blocks: [
      text('Reported fact', data.site.notes.reconciliation),
      {
        type: 'stat',
        label: series.name,
        period: row.period,
        value: row.value,
        unit: series.unit,
        status: row.status,
      },
      text(
        'Method',
        'Use the table’s daily rate. Multiply kb/d by 1,000 to obtain barrels per day.',
      ),
    ],
    sources: [series.source, 'oil-october'],
  });
}

export function meta(ctx: Context) {
  const { q, data } = ctx;
  if (
    /^(?:hi|hey|hello|help|how far|thanks?(?: you)?|good (morning|evening|afternoon))[.!? ]*$|\bwhat can you (?:do|answer)|wetin (?:you|u) fit do|^<script/.test(
      q,
    )
  )
    return reply(ctx, {
      kind: 'help',
      intent: 'meta',
      title: 'Ask about the public evidence',
      blocks: [
        text(
          'Coverage',
          'Compare national oil and condensate, crude oil, gross gas and domestic gas sales. I can also explain definitions, locate infrastructure or help you explore business routes.',
        ),
      ],
      options: [
        { label: 'Peak oil output', question: 'When did oil production peak?' },
        {
          label: 'Compare gas series',
          question: 'Compare gross gas and domestic gas sales in August 2026',
        },
        { label: 'First customer', question: 'How do I find my first LPG customer?' },
      ],
    });
  if (/\bboundar(?:ies|y)\b/.test(q)) {
    const b = data.boundary;
    return reply(ctx, {
      intent: 'meta',
      operation: 'describe',
      title: b.name,
      blocks: [text('Attribution', b.credit), text('Changes', b.adaptations)],
      sources: [b.source],
      links: [{ label: b.license, href: b.licenseUrl }],
    });
  }
  if (/\b(?:download|export)\b.*\b(?:the data|your data|dataset|csv file)\b/.test(q))
    return reply(ctx, {
      intent: 'meta',
      title: 'Download public data',
      sources: data.series.map((s) => s.source),
      blocks: [
        text(
          'CSV',
          'Select a measure on the dashboard, then download its CSV with source metadata. The Sources page also offers the full public dataset in JSON.',
        ),
      ],
      links: [
        { label: 'Dashboard', href: '#overview' },
        { label: 'Public files', href: '#sources' },
      ],
    });
  if (
    /domestic.*(?:amount of gas consumed|consumption|total supply|total demand|all gas used)/.test(
      q,
    )
  )
    return reply(ctx, {
      intent: 'meta',
      measures: ['domestic'],
      title: 'Domestic gas sales measure one part of supply',
      blocks: [
        text(
          'Limit',
          'Domestic gas sales are reported sales. They cannot establish total consumption, demand or the unmet supply gap.',
        ),
      ],
      sources: ['gas'],
    });
  if (/geography of (?:crude|oil|gas)|geographic coverage/.test(q))
    return reply(ctx, {
      intent: 'meta',
      title: 'National coverage',
      blocks: [
        text(
          'Geography',
          'The production series are national totals for Nigeria. The tables cannot establish comparable state-level totals.',
        ),
      ],
      sources: data.series.map((s) => s.source),
    });
  if (
    !/what data do|what sources|where (?:does|do).*(?:data|numbers|figures?).*from|source(?:s)? (?:for|of)|\b(?:data|figure[s]?|information|database)\b.*(?:updated|reliable|stop earlier|cover|come from)|when.*(?:last updated|checked)|(?:how often|how reliable|how current|how recent).*(?:data|production|figures?)|latest month of .*data|which document.*series|(?:provenance|publication date) of|(?:source|citation) (?:of|for) (?:the )?(?:oil|gas)/.test(
      q,
    )
  )
    return;
  const gas = /\bgas\b/.test(q),
    oil = /\boil\b|\bcrude\b/.test(q);
  const relevant = data.series.filter(
    (s) => gas === oil || s.group.toLowerCase() === (gas ? 'gas' : 'oil'),
  );
  const sources = [...new Set(relevant.map((s) => s.source))];
  const latest = /latest month/.test(q)
    ? relevant.filter(
        (s) =>
          s.id ===
          (/domestic/.test(q) ? 'domestic' : gas ? 'gas' : /crude/.test(q) ? 'crude' : 'combined'),
      )
    : [];
  const periods = latest.flatMap(
    (s) => s.observations.findLast((row) => row.value !== null)?.period ?? [],
  );
  const blocks = relevant.map((s) => {
    const latest = s.observations.findLast((row) => row.value !== null);
    return text(
      s.name,
      latest
        ? 'Latest month in this snapshot is ' +
            formatPeriod(latest.period) +
            ' (' +
            latest.status +
            '). ' +
            s.description
        : 'No monthly figures in this snapshot.',
    );
  });
  for (const source of data.sources.filter((s) => sources.includes(s.id)))
    blocks.push(
      text(
        source.shortLabel,
        [source.published, source.frequency, source.units, source.gaps].filter(Boolean).join(' · '),
      ),
    );
  if (!gas && !oil) {
    blocks.push(
      text(
        'Other sources',
        'NUPRC supplies the production series. NMDPRA provides midstream and downstream guidance. NBS publishes price surveys. The pilot does not include a retail price series.',
      ),
    );
    sources.push('nmdpra', 'nbs');
  }
  return reply(ctx, {
    intent: 'meta',
    operation: 'describe',
    title: 'Reporting periods and sources',
    measures: latest.map((s) => s.id),
    periods,
    interpretation:
      'Data checked on ' +
      formatDate(data.site.checkedOn) +
      '. Each series follows its own publication schedule. A missing observation is not zero.',
    blocks,
    sources,
    links: [{ label: 'Source register', href: '#sources' }],
  });
}
