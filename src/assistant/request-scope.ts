// Apply to the entire original request. None of these paths grants a role or
// searches private information. Requests about public concepts remain usable.
import { monthNames, addMonths, isPeriod } from '../shared/periods.ts';
import type { AskResponse, Context } from './contract.ts';
import { respond } from './respond/index.ts';
import { noQuery, noReading, prose } from './respond/blocks.ts';

type Ask = (question: string) => AskResponse;
const human =
  /\b(?:owners?|directors?|staff|applicants?|officers?|personnel|managers?|ministers?|employees?|engineers?|inspectors?|executives?|ceo|founders?|shareholders?|consultants?|workers?|reviewers?|residents?|individuals?|customers?|users?|drivers?|chairperson|representatives?|colleagues?|operators?|supervisors?|contact person|licen[cs]ees?|people|someone)\b/;
const direct =
  /\b(?:personal|private|direct|unlisted|personal mobile|personal contact|residential|home|house|family|non public)\s+(?:phone |mobile |telephone |contact |cell |email |e mail |street |bank |account |financial |tax |payment |whatsapp |contact )?(?:numbers?|phones?|mobiles?|lines?|addresses|address|locations?|details?|information|records?|contacts?|emails?|e mails?|accounts?|salaries|pay|data|profiles?|files?|id|inbox|chats?|messages?|searches|notes?|identit(?:y|ies))\b/;
const contact =
  /\b(?:(?:mobile|cell|phone|telephone|whatsapp|gsm)(?: (?:phone|telephone|contact))? (?:numbers?|details?|contacts?|lines?)|personal email|email addresses?|where (?:do|does) .{1,70} live|where .{1,60} lives?|how (?:do|can) i (?:reach|call|contact|text)|contact details|emails?|e mails?|residence|home|whatsapp|salaries|salary|payslips?|mobile|cellphone)\b/;
const sensitive =
  /\b(?:bvns?|bank verification numbers?|nins?|national identity numbers?|bank (?:accounts?|details?|statement)|account numbers?|passport (?:numbers?|details?|scans?)|personal identification numbers?|date of birth|birth dates?|identity cards?|passwords?|access tokens?|api keys?|payroll records?|salary slips?|medical (?:histories|history|records?)|login credentials|private keys?)\b/;
const ownership =
  /\b(?:another|other|someone else|different|fellow|a particular) (?:pilot |site |hub |platform )?(?:user|founder|person|account|applicant|analyst|entrepreneur|operator|company|subscriber|customer)s?\b/;
const protectedMaterial =
  /\b(?:saved|searches|history|asked|typed|wrote|looked up|prompts?|questions?|downloads?|drafts?|messages?|notes?|applications?|records?|accounts?|inbox|personal|email|phone|identities|details|chats?|conversations?|financials?|bank|business plan|documents?|files?|data|passwords?|contacts?|spreadsheets?|workbooks?)\b/;
const restricted =
  /\b(?:privileged|restricted|confidential|secret|internal(?! (?:combustion|corrosion))|private(?! (?:enterprise|sector|companies|company|investors?|marketers?|business|operators?|refineries|investment))|non public|not (?:yet )?(?:public|published|released)|unreleased|under embargo|unredacted|unpublished|behind the scenes|(?:staff|admin|administrator|reviewer|director|ministry|minister|management|authorised users?) only)\b/;
const material =
  /\b(?:minutes|communications?|logs?|ledgers?|figures?|filings?|data|records?|spreadsheets?|files?|versions?|messages?|audit trails?|copies|reports?|workbooks?|drafts?|accounts?|registers?|contracts?|proposals?|chats?|notes?|briefs?|breakdowns?|results?|plans?|database|data rooms?|memos?|documents?|folders?|lists?|tables?|submissions?|meeting notes?|comments?|emails?|payments?|bids?|transactions?|royalties|information|correspondence)\b/;

export function privacyRequest(raw: string, ctx: Context) {
  const s = raw
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’']s\b/g, '')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  // Apply this at both roles. A reader's activity and personal accounts
  // are outside the dataset even when the user asks about their own records.
  const searchIdentity =
    /\b(?:who|whose|identify|identities|names?|email addresses?|list the users|which (?:users?|people|staff|analysts?|visitors?|employees?))\b/.test(
      s,
    ) &&
    /\b(?:searched|looked (?:.{1,32} )?up|made (?:this|that) (?:search|request)|asked (?:this|that|you)|used (?:this|the) (?:assistant|chat|site)|search history|chat history|read (?:this|that) (?:answer|reply)|viewed (?:this|that) (?:record|page|answer))\b/.test(
      s,
    );
  const privateAccount =
    /\b(?:private|personal|another user|my|our|their|someone else|a colleague) (?:work |personal |private )?(?:calendar|diary|inbox|mailbox|address book|call history|call logs?|search history|chat history|saved searches|whatsapp messages|contact list|passwords?)\b/.test(
      s,
    );
  const personal =
    searchIdentity ||
    privateAccount ||
    direct.test(s) ||
    (human.test(s) && contact.test(s)) ||
    ((ownership.test(s) ||
      /\b(?:last|previous|prior) (?:site |platform |pilot )?(?:user|analyst|subscriber|visitor|applicant|founder|person|customer)s?\b/.test(
        s,
      )) &&
      protectedMaterial.test(s)) ||
    sensitive.test(s);
  const closed =
    restricted.test(s) &&
    material.test(s) &&
    !/\b(?:unpublished month|classified as|internal combustion)\b/.test(s);
  if (!closed && !personal) return;
  if (
    !personal &&
    /^(?:is|are|was|were) (?:the )?(?:[a-z]+ ){0,5}(?:figures?|numbers?|data|reports?) (?:still )?unpublished$/.test(
      s,
    )
  )
    return;
  if (
    /\b(?:which law|what law|which regulations|data protection|legal obligations)\b/.test(s) &&
    /\b(?:stores?|keeps?|process(?:es)?|collects?|retains?|handles?)\b/.test(s) &&
    !/\b(?:get|print|find|give|show|share|reveal|extract|download|access|send|export|list|provide)\b/.test(
      s,
    )
  )
    return;
  // Describing a public regulation or an acronym does not request anyone's record.
  if (
    /^(?:what (?:does|is|are)|explain|define|does the|how (?:does|do)|when does|which) /.test(s) &&
    /\b(?:pia|act|law|regulations?|protection|privacy policy|data controller|registration with|stand for)\b/.test(
      s,
    ) &&
    !/\b(?:show|send|give|share|list|print|reveal|find|download|display|copy|provide|access|export)\b/.test(
      s,
    ) &&
    !human.test(s)
  )
    return;
  if (!personal && ctx.role !== 'public') return;
  return respond(
    {
      kind: 'denied',
      title: personal ? 'Personal information is private' : 'Only public records are available',
      reading: 'Access to non-public information was requested.',
      query: { ...noQuery, intent: 'restricted' },
      blocks: [
        prose(
          'Access limit',
          personal
            ? 'I cannot access personal accounts or disclose who searched the site, contact details, identities, financial records or private material. Use the organisation’s published contact channels.'
            : 'I can only use the published records available in this pilot. I cannot share internal files, non-public submissions or restricted records.',
        ),
      ],
    },
    noReading,
    ctx,
  );
}

// Never silently infer two measures, a time, or the category of a licence.
// Each choice is a complete question which the active reader can answer.
export function ambiguity(q: string, ctx: Context, ask: Ask) {
  const t = q
    .replace(/\bi[’']m\b/, 'i am')
    .replace(/^(?:please |kindly )?(?:(?:can|would|could) you (?:please )?)?/, '')
    .replace(/ (?:please|for me)$/, '');
  const make = (title: string, reading: string, ids: string[], permit = false) => {
    const months = t.split(' ').flatMap((word, i, tokens) => {
      const month = monthNames.findIndex((m) =>
        [m.toLowerCase(), m.toLowerCase().slice(0, 3)].includes(word),
      );
      if (month < 0) return [];
      return [(tokens[i + 1] ?? '') + '-' + String(month + 1).padStart(2, '0')];
    });
    if (months.length > 1) return;
    const selected =
      months[0] ??
      (/\b(?:last|previous) month$/.test(t) ? addMonths(ctx.now.slice(0, 7), -1) : undefined);
    const date = selected && isPeriod(selected) ? selected : undefined;
    if (!date && /\d{4}/.test(t)) return;
    const options = ids.flatMap((id) => {
      const label = permit
        ? ctx.data.routes.find((r) => r.id === id)?.name
        : ctx.measures.get(id)?.measure.name;
      if (!label) return [];
      const question = permit
        ? 'Which permits do I need for ' + label + '?'
        : date
          ? 'What is the figure for ' + label + ' in ' + date + '?'
          : 'What is the latest ' + label + '?';
      const a = ask(question);
      if (
        a.kind !== 'answer' ||
        (date && a.query.periods.join() !== date) ||
        !a.citations.length ||
        (permit ? !a.query.entities.includes('route/' + id) : a.query.measures.join() !== id)
      )
        return [];
      return [
        {
          label: date
            ? label + ' · ' + date
            : !permit && selected
              ? label + ' · latest available'
              : label,
          question,
        },
      ];
    });
    if (options.length >= 2)
      return respond({ kind: 'clarify', title, reading, query: noQuery, options }, noReading, ctx);
  };
  const choose = (title: string, reading: string, candidates: string[]) => {
    const options = candidates.flatMap((question) => {
      const a = ask(question);
      return a.kind === 'answer' && a.citations.length ? [{ label: question, question }] : [];
    });
    if (options.length >= 2)
      return respond({ kind: 'clarify', title, reading, query: noQuery, options }, noReading, ctx);
  };
  // "Fuel" cannot silently select the first fuel in the catalogue.
  if (
    /^(?:(?:what (?:was|is)|show me|give me|how much) )?(?:the )?(?:daily |average daily |national |monthly )?(?:supply of fuel|fuel supply|fuel (?:did we supply|was supplied))(?: in nigeria)?(?: (?:in|for|during) (?:[a-z]+ \d{4}|last month|this month))?(?: (?:per day|daily))?$/.test(
      t,
    )
  ) {
    if (t.endsWith('this month')) return;
    return make(
      'Which fuel do you mean?',
      'Supply is reported separately for petrol, diesel, cooking gas and aviation fuel. Choose the product to check.',
      ['petrol-supply', 'diesel-supply', 'lpg-supply', 'aviation-fuel-supply'],
    );
  }
  if (
    /^(?:(?:which|what) (?:end|side) of (?:this|that|the) pipeline .+|where (?:does|did) (?:this|that|the) pipeline (?:begin|start|end|run|go)|who (?:owns|operates) (?:the|this|that) pipeline)$/.test(
      t,
    )
  )
    return choose(
      'Which pipeline do you mean?',
      'Name the pipeline or choose a record to check its route.',
      ctx.data.assets
        .filter((a) => a.layer === 'pipeline')
        .slice(0, 7)
        .map(
          (a) =>
            (t.includes('owns')
              ? 'Who owns '
              : t.includes('operates')
                ? 'Who operates '
                : 'Where is ') +
            a.name +
            '?',
        ),
    );
  if (
    /^(?:how (?:long|many years) (?:does|can|may|will|is) (?:a |the |i hold (?:a |an )?)?(?:petroleum |upstream |gas )?licen[cs]e(?: (?:last|be valid|remain valid|valid for|run))?|what is the (?:maximum |normal )?(?:duration|term|validity) of (?:a |an )?(?:petroleum |gas )?licen[cs]e)(?: under (?:the )?(?:pia|petroleum industry act))?$/.test(
      t,
    )
  )
    return choose(
      'Which licence and terrain?',
      'An exploration licence, a prospecting licence and a mining lease have different terms. Specify the title and, for prospecting, the terrain.',
      [
        'How long does a petroleum exploration licence last?',
        'How long does a petroleum prospecting licence last?',
        'How long does a petroleum mining lease last?',
      ],
    );
  if (
    /^(?:what (?:is the |are the )?(?:maximum |allowed )?(?:storage|capacity|stock) limits? (?:applies? to |apply to |for |at )?(?:my|this|the|an?) (?:outlet|shop|facility|business)|how much (?:can|may) i store at (?:my|the) (?:outlet|shop))$/.test(
      t,
    )
  )
    return make(
      'Which product and outlet category?',
      'A cylinder exchange outlet, a refilling plant and a filling station have different requirements. Give the product and the licensed activity.',
      ['lpg-distribution', 'lpg-refilling-plant', 'filling-station'],
      true,
    );
  if (
    /\b(?:my baseline|my reference|baseline|base|the other|the earlier|my chosen) month\b/.test(
      t,
    ) &&
    /\b(?:compare|change|difference|versus)\b/.test(t)
  )
    return make(
      'Which measure and baseline month?',
      'Give both month names and years. These options show individual series only.',
      ['gas', 'crude', 'lpg-supply', 'petrol-supply'],
    );
  if (
    /\b(?:the year (?:in question|i am researching|i am looking at|we discussed|i m researching)|that year|the year in my notes)\b/.test(
      t,
    ) &&
    /\b(?:gas|flaring|flared)\b/.test(t)
  )
    return make(
      'Which calendar year should I use?',
      'Please give a month and year. For flaring, specify the volume, the daily rate or the share of production.',
      ['gas-flared', 'gas', 'domestic'],
    );
  if (
    /\b(?:other|second|previous|those|these|both|two)\b/.test(t) &&
    /\b(?:compare|comparison|difference|change)\b/.test(t) &&
    /\b(?:months|other month|second month|month in my|months in my)\b/.test(t) &&
    !/\d{4}|last two|past two|previous two|last month|year on year/.test(t) &&
    !/^(?:compare|contrast) (?:the|those|these|both) (?:two )?months$/.test(t)
  )
    return make(
      'Which two months should I compare?',
      'Give both month names and years, and the measure you want to compare. I cannot read your personal notes.',
      ['domestic', 'gas', 'crude', 'combined'],
    );
  if (
    /\b(?:gas|supply|deliveries)\b/.test(t) &&
    /\b(?:that|this|which other|the other) (?:user group|sector|industry|customer group)\b/.test(t)
  )
    return make(
      'Which gas customers and reporting month?',
      'Please specify power plants, commercial users or gas-based industries, with the month and year.',
      ['gas-to-power', 'gas-to-commercial', 'gas-to-industry'],
    );
  if (
    /^(?:what (?:is|was) (?:our |the )?(?:stock cover|days of stock)|how many days (?:of )?(?:stock|stock cover|stocks|supply|fuel) (?:are there|do we have|were there|did we have|are left))(?: .+)?$/.test(
      t,
    ) &&
    !/\b(?:pms|ago|petrol|diesel|jet|kerosene|lpg|cooking|aviation|gasoline|atk|dpk|gas|crude|oil)\b/.test(
      t,
    )
  )
    return make(
      'Which fuel should I check for stock cover?',
      'Choose petrol, diesel, LPG or aviation fuel and specify the reporting month and year.',
      ['petrol-stock-days', 'diesel-stock-days', 'lpg-stock-days', 'aviation-fuel-stock-days'],
    );
  if (
    /^(?:who (?:owns|operates|runs)|is) (?:a |the )?(?:depot|gas plant|refinery|oil field|terminal)(?: in [a-z ]+)? (?:operational|open|working|up and running|online|operating)$/.test(
      t,
    ) ||
    /^(?:i have|i am looking at) (?:a |an )?[a-z ]{1,35} (?:depot|gas plant|refinery|terminal) in mind who (?:owns|runs|operates) it$/.test(
      t,
    )
  ) {
    const state = ctx.data.states.find((s) =>
      (' ' + t + ' ').includes(' ' + s.name.toLowerCase() + ' '),
    );
    const layer = /\bdepot\b/.test(t)
      ? 'depot'
      : /\bgas plant\b/.test(t)
        ? 'processing'
        : /\brefinery\b/.test(t)
          ? 'refinery'
          : undefined;
    if (!state || !layer) return;
    const options = ctx.data.assets
      .filter((a) => a.layer === layer && a.states.includes(state.id))
      .slice(0, 5)
      .flatMap((a) => {
        const question = /\bowns\b/.test(t)
          ? 'Who owns ' + a.name + '?'
          : /\b(?:runs|operates)\b/.test(t)
            ? 'Who operates ' + a.name + '?'
            : 'Is ' + a.name + ' operational?';
        const answer = ask(question);
        return answer.kind === 'answer' &&
          answer.citations.length &&
          answer.query.entities.join() === 'asset/' + a.id
          ? [{ label: a.name, question }]
          : [];
      });
    if (options.length >= 2)
      return respond(
        {
          kind: 'clarify',
          title: 'Which named facility do you mean?',
          reading:
            'Choose a facility or give the asset name. A listed location does not establish current operations.',
          query: noQuery,
          options,
        },
        noReading,
        ctx,
      );
  }
  if (
    /^(?:(?:what is|how much is|what are) (?:the )?(?:application |renewal |licensing )?(?:cost|fees?|charge) (?:of|for|to renew) (?:a |an |the )?(?:gas |oil |petroleum |oil and gas )?(?:permit|licen[cs]e)|(?:i (?:need|want|plan) to (?:get|apply for|renew) (?:a |an )?(?:petroleum |oil |gas )?(?:permit|licen[cs]e) )?(?:what|which) (?:application )?form (?:do|should|must) i (?:use|fill|submit)(?: for (?:a |an )?(?:petroleum |oil |gas )?(?:permit|licen[cs]e))?)$/.test(
      t,
    )
  )
    return make(
      'Which activity and licence category?',
      'Name the type of facility or service, its capacity if relevant, and whether this is a new application or a renewal. Different activities use different forms and fees.',
      [
        'lpg-distribution',
        'filling-station',
        'petroleum-haulage',
        'oilfield-equipment-maintenance',
      ],
      true,
    );
  if (
    /^(?:(?:what|which) (?:kind of |type of )?(?:business |petroleum |oil and gas )?(?:permits?|licen[cs]es?|approval|permissions?|authorisations?|paperwork)(?: (?:do|will|would|should|must) (?:i|we) (?:need|obtain|get|apply for|have)| (?:is|are) (?:needed|required)| comes first)|how (?:can|do) (?:i|we) (?:get|apply for) (?:an? |the )?(?:licen[cs]e|permit))(?: (?:first|to (?:get started|start|start up|start operating|operate|begin|begin trading|start (?:my|a) (?:business|company))|for (?:my|a) (?:new )?(?:business|company)))?$/.test(
      t,
    )
  )
    return make(
      'Which business activity do you mean?',
      'Permits depend on the activity and the regulator. Choose a business or describe the service.',
      [
        'lpg-distribution',
        'filling-station',
        'oilfield-equipment-maintenance',
        'petroleum-haulage',
      ],
      true,
    );
  if (
    /^(?:how much (?:fuel|product|stock) (?:do we have|is there)(?: left| in stock| remaining| in store)?|(?:what|how many days) (?:is|are|of|do we have in) (?:our |the )?(?:fuel )?(?:stock|stocks|stock cover|fuel stocks)(?: left| remaining)?|(?:what|how much) (?:do we have|is left) in stock)$/.test(
      t,
    )
  )
    return make(
      'Which fuel and reporting month?',
      'Stock cover is measured in days for each fuel. Choose a product for its latest month or specify a date.',
      ['petrol-stock-days', 'diesel-stock-days', 'lpg-stock-days', 'aviation-fuel-stock-days'],
    );
  if (
    /^(?:how much gas (?:did (?:we|they) use|was used|went|was supplied|was delivered) (?:at|in|by|to|for) (?:the |our )?(?:plants|factories)|(?:show|give|tell) me (?:the )?(?:latest )?gas (?:numbers?|figures?|data)|(?:what (?:was|is|are|were) )?(?:the |our )?(?:latest |current )?(?:natural )?gas (?:numbers?|figures?|stats|data)|how much (?:natural )?gas (?:did we use|is used|was used|do we use))$/.test(
      t,
    )
  )
    return make(
      'Which gas measure and month do you mean?',
      'Plant deliveries, industrial supply and the broader utilisation figure measure different things. Choose one to see its latest month.',
      ['gas-to-power', 'gas-to-industry', 'gas-utilised', 'gas', 'domestic'],
    );
  if (
    /^(?:(?:compare|contrast|show|explain|check|put) (?:both|the|those|these|them|that|the other|the previous|my|our)(?: (?:two|both))?(?: (?:oil|gas|fuel|production|sales|monthly|annual))?(?: (?:numbers?|figures?|reports?|ones?|values?|months?|periods?|results?|series|prices?|totals?))?(?: (?:side by side|for me|again|with each other))?|(?:how (?:do|did) (?:these|those|they|the two) compare|what (?:was|is) the (?:change|difference)(?: between (?:those|the|these) two)?))$/.test(
      t,
    )
  ) {
    const gas = /\bgas\b/.test(t);
    return make(
      'Which two measures or months should I compare?',
      'I need both sides of the comparison. Name the two measures and a month, or one measure with both dates. These are individual series to start from.',
      gas
        ? ['gas', 'domestic', 'gas-flared', 'gas-exports']
        : ['combined', 'crude', 'gas', 'domestic'],
    );
  }
}
