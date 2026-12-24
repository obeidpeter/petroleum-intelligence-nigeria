// A facility can answer a question about its status or connections even when its individual
// output is unavailable. Only resolve those questions if a single record covers every qualifier.
import { isAhead } from '../shared/asset-words.ts';
import { byId } from '../shared/by-id.ts';
import { unitInWords } from '../shared/conversion.ts';
import { formatPeriod } from '../shared/periods.ts';
import type { AskResponse, Context } from './contract.ts';
import { readerOf } from './intents/phrases.ts';
import { sentencesOf, type Asset } from './intents/places/facts.ts';
import { readAndTag } from './pipeline.ts';
import { prose } from './respond/blocks.ts';
import { respond } from './respond/index.ts';
import { linkToRecord } from './respond/links.ts';
import { namesOfKind, spansOf } from './taggers/span.ts';

/** Leave ambiguity, denials, unrecognised dates and unsupported subquestions untouched. */
export function refineFacilities(
  text: string,
  ctx: Context,
  base: AskResponse,
  ask: (q: string) => AskResponse,
): AskResponse | undefined {
  if (base.kind !== 'not_covered') return;
  if (
    !base.query.entities.some((id) => id.startsWith('asset/')) &&
    !/\b(?:classif\w*|condensate|fpso|pipeline|refinery|mapped|map|pin|capacity|designed|status|liquid)\b/i.test(
      text,
    )
  )
    return;
  const q = readAndTag(text, ctx);
  const A = namesOfKind(q, 'asset');
  const P = spansOf(q, 'period');
  const U = spansOf(q, 'unit');
  if (
    A.length !== 1 ||
    A[0]?.value.ids.length !== 1 ||
    P.length > 1 ||
    U.length > 1 ||
    spansOf(q, 'polarity').length ||
    q.tokens.some((t) => t.corrected || t.candidates)
  )
    return;
  const asset = byId(ctx.data.assets, A[0].value.ids[0]);
  if (!asset) return;
  const period = P[0]?.value;
  if (period && period.form !== 'month' && period.form !== 'latest') return;
  const month = period?.form === 'month' ? period.month : undefined;
  const { name, statusAsOf, evidence } = asset;
  const { text: line, has } = readerOf(q, { A, P, U });
  // The tagger has already resolved A (asset name) and P (period). Do not silently discard a
  // country, requested unit, quantity, direction of transfer or other extra condition.
  const words = line
    .trim()
    .split(' ')
    .filter(
      (w) =>
        !/^(A|P|the|is|was|a|at|for|in|of|to|this|that|its|what|which|does|do|did|please|show|me|tell|your|you|on)$/.test(
          w,
        ),
    );
  const only = (pattern: RegExp) => words.every((w) => pattern.test(w));

  // Reuse the ordinary record answer, including its capacity basis, date, map warnings and links.
  const record = (facet: string) => {
    const out = ask(`What is the ${facet} of ${name}?`);
    if (
      out.kind === 'answer' &&
      out.query.entities.length === 1 &&
      out.query.entities[0] === `asset/${asset.id}`
    )
      return out;
    return undefined;
  };
  // A design or nameplate rating is distinct from actual throughput. A requested unit must
  // denote the exact stored rate and scale, even when the user writes an abbreviation.
  if (
    !period &&
    asset.capacity &&
    (has('capacity|nameplate') ||
      (has('designed|rated') && has('process|refine|carry|handle|store|generate'))) &&
    (!has('planned|proposed') || isAhead(asset)) &&
    (!has('refine|refining') || asset.layer === 'refinery') &&
    (!has('process|processing') || /^(refinery|processing)$/.test(asset.layer)) &&
    (!has('carry') || asset.layer === 'pipeline') &&
    (!has('store|storage') || asset.layer === 'depot') &&
    (!has('generate|generation') || asset.layer === 'power') &&
    only(
      /^(U|planned|proposed|design|designed|rated|capacity|nameplate|refining|refine|processing|process|carry|handle|store|storage|generate|generation|how|many|much|project)$/,
    )
  ) {
    const wanted = U[0]?.value.unit;
    const native = asset.capacity.unit
      .replace('standard ', '')
      .replace(' per day', ' a day')
      .replace(/^MW$/, 'megawatts')
      .replace(/^m³$/, 'cubic metres');
    if (!U.length || (wanted && unitInWords(wanted) === native)) return record('capacity');
  }
  if (
    !month &&
    has('status|operating|running') &&
    only(/^(status|operational|operating|running|most|recent|reported|update|project|facility)$/)
  )
    return record('status');
  if (
    !period &&
    asset.layer === 'pipeline' &&
    has('states') &&
    (!has('fct') || asset.states.includes('fct')) &&
    only(
      /^(states|and|fct|data|map|records|link|linked|with|connect|cross|through|pass|passes|run|runs)$/,
    )
  )
    return record('location');
  // A question about how a map feature was drawn is answerable from its provenance.
  // It does not establish whether the real facility has ever been surveyed.
  const corridor = asset.precision === 'corridor' && asset.location.method === 'sketch';
  if (
    !period &&
    (!has('route|line') || corridor) &&
    has('pin|marker|map|mapped|location|position|route|line|point') &&
    has('accuracy|accurate|approximate|exact|precise|precision|survey(ed|s)?') &&
    (has('accuracy|precision|how (accurate|precise)|or approximate') ||
      /^(is|was) /.test(line.trim())) &&
    !has('where|give|coordinates|gps') &&
    only(
      /^(how|accuracy|accurate|approximate|exact|precise|precision|surveyed|survey|surveys|based|from|taken|drawn|using|map|mapped|plotted|shown|location|pin|marker|position|route|line|point|or|an)$/,
    )
  ) {
    const out = record('location');
    if (out)
      return {
        ...out,
        title: corridor ? `${name}: approximate route` : `${name}: approximate map location`,
        blocks: [
          prose(
            'Map precision',
            corridor
              ? 'The map shows a sketch of the corridor. It does not give a surveyed route.'
              : 'This map does not give a surveyed position.',
          ),
          ...out.blocks,
        ],
      };
  }

  // A company and a regulator may report different capacities. Require the named regulator's
  // own evidence for this period. Never supply a second figure that the dataset omitted.
  if (
    asset.capacity &&
    has('capacity') &&
    has('agree|match|same|differ~') &&
    only(
      /^(capacity|nameplate|figure|figures|shown|agree|match|same|as|with|differ|different|from|nmdpra|nerc|regulator|report|reported|data)$/,
    )
  ) {
    const comparison = evidence.find((e) => {
      const publisher = byId(ctx.data.sources, e.source)?.publisherId;
      return (
        publisher &&
        words.includes(publisher) &&
        (!month || e.date?.slice(0, 7) === month) &&
        /\b(?:lower|higher) capacity than\b/i.test(e.supports)
      );
    });
    const out = comparison && record('capacity');
    if (out && comparison)
      return {
        ...out,
        title: `The figures differ. ${out.title}`,
        blocks: [prose('Regulator’s comparison', comparison.supports), ...out.blocks],
      };
  }

  // When "producing" means whether a refinery was running, require a dated operating record.
  // An operating date alone is never a quantity or a claim about every day of the month.
  if (
    asset.layer === 'refinery' &&
    month &&
    statusAsOf?.slice(0, 7) === month &&
    has('was|is') &&
    has('producing|running|operating') &&
    only(/^(producing|running|operating|still)$/) &&
    evidence.some(
      (e) =>
        e.date === statusAsOf &&
        /\b(running|no production|shut down|not producing)\b/i.test(e.supports),
    )
  ) {
    const out = record('status');
    if (out)
      return {
        ...out,
        interpretation: `Reported operating status for ${formatPeriod(month)}. No output volume is inferred.`,
      };
  }
  if (period) return;
  if (
    asset.layer === 'field' &&
    has('(what|which) (fpso|vessel)') &&
    has('(receiv~|take~|process~)') &&
    has('from (the )?A') &&
    only(/^(fpso|vessel|receives?|takes?|processes|production|output|from)$/)
  ) {
    const vessels = ctx.data.assets.filter(
      (other) =>
        asset.related?.includes(other.id) &&
        other.layer === 'terminal' &&
        /\bFPSO\b/i.test(other.name) &&
        other.related?.includes(asset.id),
    );
    const vessel = vessels[0];
    if (
      vessels.length === 1 &&
      vessel &&
      !isAhead(vessel) &&
      !isAhead(asset) &&
      sentencesOf(asset).some((s) => /floating production|FPSO/i.test(s))
    )
      return documented(
        ctx,
        asset,
        `Associated production vessel for ${name}`,
        vessel.name,
        vessel,
      );
  }
  if (
    has(
      'classif~|list~|crude (oil )?or condensate|condensate or crude|(type|kind|category) of liquid~|(what|which) liquid~',
    ) &&
    only(
      /^(nuprc|classif\w*|lists?|listed|as|liquids?|from|crude|oil|or|condensate|by|how|output|kind|type|category|produces?|produced|comes?)$/,
    )
  ) {
    const sentence = sentencesOf(asset).find((s) =>
      /\bNUPRC (?:lists|classifies|records) .+ as (?:crude oil|condensate)\b/i.test(s),
    );
    if (sentence) return documented(ctx, asset, `NUPRC’s classification for ${name}`, sentence);
  }
}

/** Preserve both ends of a documented relationship and the sources for each. */
function documented(ctx: Context, asset: Asset, subject: string, finding: string, other?: Asset) {
  const records = other ? [asset, other] : [asset];
  return respond(
    {
      kind: 'answer',
      title: `${subject}: ${finding}`,
      reading: `${subject}.`,
      query: {
        intent: 'asset',
        operation: 'describe',
        measures: [],
        periods: [],
        entities: records.map((r) => `asset/${r.id}`),
      },
      blocks: records.map((r) => prose(r.name, r.description)),
      cites: records.flatMap((r) => r.evidence),
      links: records.flatMap((r) => linkToRecord('asset', r.id, ctx) ?? []),
    },
    { corrections: [], notUsed: [] },
    ctx,
  );
}
