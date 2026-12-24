// What people ask about this site itself: who runs it, where the figures come from, how to cite them.
import { rowsOf, rule, type Rows } from '../rows.ts';

const here = '(this|the|your|una) (web ?site|site|platform|page)|web ?site|pages?|platform';
const figures = 'figures?|numbers?|data|charts?|graphs?|tables?|statistics|maps?|content|text';
const inWork =
  '(final|my|a|the)? ?(year )?(project|thesis|dissertation|essay|paper|report|article|newsletter|book|presentation|slides?|assignment|blog|story)|sell|students?|class|school|university';

const table: Rows = [
  [
    'guide/about-corrections',
    rule(
      /* says */ ['it cannot take reports of mistakes', 'If a figure or a rule here differs'],
      /* ask */ [
        'wrong|mistakes?|errors?|incorrect|inaccurate|outdated|out of date|corrections?',
        'who|whom|where|how|contact|write|report|tell|email|reach|notify|inform',
        `${here}|your?|una|here`,
      ],
      /* not */ 'pumps?|station|regulator|government|company|application|permit|licen[cs]es?|nogic|check',
      /* also */ 'looks?|found|find|fees?|numbers?|figures?|one of',
      /* title */ 'This site cannot take reports of mistakes',
    ),
  ],
  [
    'guide/about-citing',
    rule(
      /* says */ [
        'so name the publisher and the document first',
        'Then name this site',
        'For a formal report',
      ],
      /* ask */ [
        'cite|citing|citations?|bibliography|footnotes?|referenc(e|ing)|acknowledge|credit',
        `how|should|must|need|what|can|may`,
        `${figures}|${here}|you|it`,
      ],
      /* not */ 'boundar(y|ies)|borders?|outlines?|reference (price|number)|carbon|tax|letters?|bank',
      /* also */ `${inWork}|${figures}|use|oil|gas|production`,
      /* title */ 'Name the publisher and its document first, and then this site',
    ),
  ],
  [
    'guide/about-reuse',
    rule(
      /* says */ ['The state boundaries have a Creative Commons Attribution licence'],
      /* ask */ [
        'boundar(y|ies)|borders?|outlines?|shapes?',
        'state|map',
        'credit|reuse|copy|licen[cs]e|use|free',
      ],
      /* not */ undefined,
      /* also */ 'who|made|draw|drew|must|give|come|from',
      /* title */ 'They need a credit: their licence is Creative Commons Attribution',
    ),
    rule(
      /* says */ [
        'The terms of each publisher apply',
        'No reuse terms were found for the reports of the two petroleum regulators',
        'If your use depends on them, ask the publisher',
      ],
      /* ask */ [
        '(can|may|could) (i|we|anybody|anyone|people|someone)|allowed|permission|free to|ok to|okay to|legal to|copyright(ed)?',
        '(re)?use|copy(ing)?|re ?publish|publish|re ?print|share|sell|screenshots?|quote|copyright(ed)?',
        `your|una|${here}`,
        figures,
      ],
      /* not */ undefined,
      /* also */ `${inWork}|production|into|in|commercial(ly)?|business|money`,
      /* title */ 'Each publisher’s own terms apply to its figures',
    ),
  ],
  [
    'guide/methods-map',
    rule(
      /* says */ ['The state boundaries are simplified from'],
      /* ask */ [
        'boundar(y|ies)|borders?|outlines?|shapes?',
        'state|map',
        'who|where|source|from|made|dr[ae]w',
      ],
    ),
    rule(
      /* says */ [
        'the status is “not stated”',
        'That does not mean closed',
        'A record says “operating”',
      ],
      /* ask */ [
        'not stated|status',
        'stated|status',
        'clos(e|ed)|shut|mean(s|ing)?|working|operating|why|still',
      ],
      /* not */ 'permit|licen[cs]es?|application|portal|provisional|estimated|confirmed',
      /* also */ 'shows?|its|been|down|has|as|depots?|plants?|tank farm|terminal|say|says|on|map|record',
      /* title */ '“Not stated” does not mean closed',
    ),
    rule(
      /* says */ ['If something is absent', 'The map is not a full list'],
      /* ask */ [
        '(not|no|missing|absent|without|never|left off|cannot (find|see)).*map|map.*(not|no|missing|absent|without|leaves? out|left out)',
        'illegal(ly)?|exist(s|ed)?|real|closed|shut|fake|licen[cs]ed|operating|why|mean',
      ],
      /* not */ `state production|boundar\\w*|spills?`,
      /* also */ 'depots?|stations?|plants?|refiner(y|ies)|behind|near|beside|street|house|town|show(n|s)?|facilit(y|ies)',
      /* title */ 'The map cannot tell you that, because it is not a full list',
    ),
  ],
  [
    'guide/about-purpose',
    rule(
      /* says */ ['It does not search the web', 'The assistant looks up the same records'],
      /* ask */ [
        '(re)?search(es|ing)?|look(s|ing)?|browse|check|google|use|go|connect(ed)?|get',
        'internet|the web|online|google|world wide web',
        'you|una|assistant|it|answers?',
      ],
      /* not */ 'portal|nuprc|nmdpra|apply|application|licen[cs]es?|permits?|pay|regist\\w*|status',
      /* also */ 'when|ask|question|something|live|give|get|answers?|from',
      /* title */ 'The assistant does not search the web',
    ),
    rule(
      /* says */ ['The assistant looks up the same records', 'It does not search the web'],
      /* ask */ [
        'human( being)?|persons?|robot|machine|bot|chat ?bot|computer|ai|artificial intelligence|somebody|real people',
        'you|una|me|this|talking|speaking|chatting|repl(y|ying|ies)|answer(s|ing)?|assistant|behind',
      ],
      /* not */ 'work(s|ed)? (at|in|for)|station|company|depot|jobs?|employ\\w*|death|report|killed|inspect\\w*|equipment|import\\w*',
      /* also */ 'here|just|real|really',
      /* title */ 'The assistant is a program and not a person',
    ),
  ],
  [
    'guide/about-independence',
    rule(
      /* says */ ['This site is independent', 'It is not an official publication'],
      /* ask */ [
        'government|official|private(ly)?|nnpc|nuprc|nmdpra|ministry|federal|independent',
        '(this|your|the|una) (web ?site|site|platform)|web ?site|you|una',
        'own(s|ed|er|ers)?|behind|private|belongs?|part of|official|run(s)?|from|or|work for|government (web ?)?site',
      ],
      /* not */ 'portal|station|fields?|blocks?|licen[cs]es?|permits?|approval|figures?|apply|refiner(y|ies)|pipelines?|how much|bid|does nnpc',
      /* also */ 'people|get|persons?|compan(y|ies)',
      /* title */ 'This site is independent',
    ),
  ],
  [
    'guide/about-checking',
    rule(
      /* says */ [
        'Each figure is taken from the publisher’s own file',
        'Where a file allows it, the parts are added up',
        'These checks find copying errors',
        'They cannot show that a publisher measured correctly',
      ],
      /* ask */ [
        'how|what do you do|do you|can i|who',
        'check(s|ed|ing)?|verif(y|ied)|accura(te|cy)|correct(ly)?|trust|reliab(le|ility)|make sure|copied',
        figures,
        `you|your|una|${here}|here`,
      ],
      /* not */ 'nuprc|nmdpra|nnpc|opec|metering|pumps?|permit|status|january|report a|wrong',
      /* also */ 'make|sure|copied|publish(ed)?',
      /* title */ 'Figures are taken from the publisher’s own file and compared with its totals',
    ),
  ],
  [
    'guide/methods-oil-spills',
    rule(
      /* says */ [
        'So this site shows no totals worked out from the records',
        'Its website offers the file',
      ],
      /* ask */ [
        'why',
        'spills?',
        'count(s|ed)?|numbers?|total(s)?|figures?|show|publish|data|have|give|find',
      ],
      /* not */ 'happen|cause[sd]?|increas\\w*|sabotage|so many',
      /* also */ 'you|site|list|here',
      /* title */ 'NOSDRA has not agreed yet, so this site shows no count of its records',
    ),
  ],
  [
    'guide/methods-averages',
    rule(
      /* says */ [
        'The average of a daily rate, such as oil output',
        'The average of volumes, counts, prices',
      ],
      /* ask */ [
        'averages?|mean',
        'do you|does (this|the) site|are (the|your)|is (the|your)|how (do|are|is)|just|simpl[ey]',
        'divid(e|es|ed)|weight(s|ed|ing)?|add(s|ed)? up|work(ed)? out|calculat(e|ed|es)|comput(e|ed)|simple (mean|average)|days in',
      ],
      /* not */ '20[0-2]\\d|last (month|year)|january|june',
      /* also */ 'months?|years?|oil|gas|output|production|by|how many|there|just|then|number|days?',
      /* title */ 'Averages of a daily rate are weighted by days, and others are simple means',
    ),
  ],
];

export const aboutSite = rowsOf(table);
