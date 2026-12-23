import { isPublished } from '../shared/observation.ts';
import type {
  Answer,
  Asset,
  Boundaries,
  Dataset,
  GuidanceSource,
  Metric,
  Observation,
  Position,
  PublishedObservation,
  Range,
  Source,
} from '../shared/types.ts';

/** Finds an element that the page is known to contain. The caller states its type. */
const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector(selector) as T;
const main = find('main');
const sidebar = find('#sidebar');
const menu = find('#menu');
const pages = {
  overview: ['Petroleum Intelligence', 'Overview'],
  atlas: ['Petroleum Intelligence', 'Infrastructure atlas'],
  assistant: ['Petroleum Intelligence', 'Evidence assistant'],
  founders: ['Enterprise', 'Entrepreneur hub'],
  sources: ['Reference', 'Sources & methods'],
} satisfies Record<string, [section: string, title: string]>;
const icons: Record<string, string> = {
  brand:
    '<path d="M12 2s-6 7-6 12a6 6 0 1 0 12 0c0-2.5-1.5-5-2.5-6.5-.4 2-1.5 3.3-3.5 4.5 1-3 1-6 0-10Z"/><path d="M10 17c1 1.5 3 1.5 4 0"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3Z"/><path d="M9 3v15m6-12v15"/>',
  sparkle:
    '<path d="M12 2c.6 5.7 2.6 7.7 8 8-5.4.5-7.4 2.5-8 8-.5-5.5-2.5-7.5-8-8 5.5-.3 7.5-2.3 8-8Zm6 13v6m-3-3h6M5 2v5M2.5 4.5h5"/>',
  briefcase:
    '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M3 13h18m-11 0v2h4v-2"/>',
  book: '<path d="M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1Zm0 0v14"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v5m10-5v5M3 10h18"/>',
  oil: '<path d="M12 3s-6 6.8-6 11a6 6 0 1 0 12 0c0-4.2-6-11-6-11Z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
  gas: '<path d="M12 3c1 5-5 6-5 11a5 5 0 0 0 10 0c0-2.3-1-4-2.4-5.2-.2 2-1.4 3.2-2.6 3.5 1.3-3 1-6 0-9.3Z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8v.1"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  file: '<path d="M5 3h9l5 5v13H5Z"/><path d="M14 3v6h5M8 13h8m-8 4h6"/>',
};
const colours: Record<string, string> = {
  field: '#257358',
  pipeline: '#6c509f',
  processing: '#137f99',
  terminal: '#a16a28',
  refinery: '#b24f4d',
};
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const entities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const esc = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, (char) => entities[char] as string);
const periodText = (time: string) => months[Number(time.slice(5, 7)) - 1] + ' ' + time.slice(0, 4);
const humanDate = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date));
const number = (value: number, digits = 2) =>
  new Intl.NumberFormat('en-NG', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
const link = (url: string, label: string) =>
  '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(label) + '</a>';
const icon = (name: string) => '<span data-icon="' + name + '"></span>';
const selectedRoute = () => location.hash.replace(/^#/, '').split('/');
// The build checks that every series and source named in the data exists.
const metricById = (id: string) => data.metrics[id] as Metric;
const sourceFor = (metric: Metric, row: Observation) =>
  data.sources[row.source || metric.source] as Source;
const periodIndex = (period: string) =>
  Number(period.slice(0, 4)) * 12 + Number(period.slice(5, 7));
/** Set once the dataset has loaded; render() does nothing before that. */
let data: Dataset;
let boundaries: Boundaries | undefined;
let mapPromise: Promise<Boundaries> | undefined;
let currentPage = '';
interface Comparison {
  start?: string | undefined;
  end?: string | undefined;
}
interface ChartState extends Comparison {
  metric: string;
  geography: string;
  brief: boolean;
}
let chart: ChartState = { metric: 'combined', geography: 'Nigeria', brief: false };
const atlas = {
  layers: new Set(Object.keys(colours)),
  query: '',
  sector: 'All sectors',
  asset: '',
  zoom: 1,
  listOnly: false,
};
let lastAnswer: { question: string; result: Answer } | undefined;
let backdrop: HTMLButtonElement | undefined;

function paintIcons(root: ParentNode = document) {
  for (const el of root.querySelectorAll<HTMLElement>('[data-icon]:empty')) {
    const content = icons[el.dataset['icon'] ?? ''];
    if (content)
      el.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        content +
        '</svg>';
  }
}
function menuState(open: boolean, restoreFocus = false) {
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  sidebar.classList.toggle('open', open);
  if (open && !backdrop) {
    backdrop = document.createElement('button');
    backdrop.className = 'backdrop';
    backdrop.setAttribute('aria-label', 'Close navigation');
    backdrop.tabIndex = -1;
    backdrop.addEventListener('click', () => menuState(false, true));
    document.body.append(backdrop);
    sidebar.querySelector<HTMLElement>('[aria-current]')?.focus();
  }
  if (!open && backdrop) {
    backdrop.remove();
    backdrop = undefined;
  }
  if (restoreFocus) menu.focus();
}
menu.addEventListener('click', () => menuState(menu.getAttribute('aria-expanded') !== 'true'));
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true')
    menuState(false, true);
});
find('.skip').addEventListener('click', (event) => {
  event.preventDefault();
  main.focus();
  main.scrollIntoView();
});
function render(restore = false) {
  if (!data) return;
  const [route, detail] = selectedRoute();
  const page = Object.hasOwn(pages, route ?? '') ? (route as keyof typeof pages) : 'overview';
  for (const item of document.querySelectorAll<HTMLElement>('[data-nav]')) {
    if (item.dataset['nav'] === page) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }
  find('#section-label').textContent = pages[page][0];
  find('#page-label').textContent = pages[page][1];
  document.title = pages[page][1] + ' | Petroleum Intelligence Nigeria';
  currentPage = page;
  if (page === 'overview') renderOverview();
  if (page === 'atlas') renderAtlas(detail);
  if (page === 'assistant') renderAssistant();
  if (page === 'founders') renderFounders(detail);
  if (page === 'sources') renderSources();
  paintIcons();
  menuState(false);
  if (restore) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
}
window.addEventListener('hashchange', () => render(true));
function mast(label: string, title: string, body: string, stamp = '') {
  return (
    '<div class="mast"><div><span class="eyebrow">' +
    label +
    '</span><h1>' +
    title +
    '</h1><p>' +
    body +
    '</p></div>' +
    stamp +
    '</div>'
  );
}
function kpi(id: string, label: string, iconName: string) {
  const metric = metricById(id);
  const available = metric.rows.filter(isPublished);
  const row = available.at(-1) as PublishedObservation;
  const previous = available.at(-2);
  const shortUnit = id === 'domestic' ? 'Bscf/d' : 'm b/d';
  const dailyValue = (item: PublishedObservation) =>
    item.value /
    1000 /
    (id === 'domestic'
      ? new Date(Date.UTC(+item.period.slice(0, 4), +item.period.slice(5, 7), 0)).getUTCDate()
      : 1);
  const val = dailyValue(row);
  const change = previous?.value ? (val / dailyValue(previous) - 1) * 100 : null;
  return (
    '<article class="card metric"><div class="metric-head"><span class="metric-icon" data-icon="' +
    iconName +
    '"></span>' +
    label +
    '</div><div class="metric-value">' +
    number(val, 3) +
    ' <span>' +
    shortUnit +
    '</span></div><div class="metric-foot"><span>' +
    periodText(row.period) +
    ' · ' +
    esc(row.status) +
    '</span>' +
    (change !== null
      ? '<span class="' +
        (change < 0 ? 'negative' : 'positive') +
        '">' +
        (change > 0 ? '+' : '') +
        number(change) +
        '% MoM</span>'
      : '') +
    '</div><div class="metric-foot">' +
    link(sourceFor(metric, row).url, 'NUPRC source') +
    (id === 'domestic' ? ' · daily average calculated' : '') +
    '</div></article>'
  );
}
function renderOverview() {
  main.innerHTML =
    mast(
      'National dashboard',
      'Petroleum Intelligence',
      'Explore Nigeria’s reported oil and gas production, domestic gas sales and petroleum infrastructure.',
      '<span class="date-tag">' +
        icon('calendar') +
        'Sources checked ' +
        humanDate(data.checkedOn) +
        '</span>',
    ) +
    '<div class="metrics">' +
    kpi('combined', 'Oil and condensate', 'oil') +
    kpi('crude', 'Crude oil only', 'oil') +
    kpi('domestic', 'Domestic gas sales', 'gas') +
    '</div>' +
    '<div class="dashboard-grid"><section class="card pad" aria-labelledby="trend-title"><div class="card-head"><div><h2 id="trend-title">Production and domestic supply</h2><p>National monthly series from NUPRC.</p></div><span class="tag">Nigeria</span></div>' +
    '<div class="controls"><div class="field"><label for="metric">Measure</label><select id="metric">' +
    Object.entries(data.metrics)
      .map(([id, m]) => '<option value="' + id + '">' + esc(m.name) + '</option>')
      .join('') +
    '</select></div>' +
    '<div class="field"><label for="from">Compare from</label><select id="from"></select></div><div class="field"><label for="to">Compare to</label><select id="to"></select></div>' +
    '<div class="field"><label for="geography">Geography</label><select id="geography"><option value="Nigeria">Nigeria</option><option value="state">State level</option></select></div></div><div id="chart-content"></div></section>' +
    '<section class="card pad" aria-labelledby="map-preview-title"><div class="card-head"><div><h2 id="map-preview-title">Infrastructure atlas</h2><p>Explore ' +
    data.gis.assets.length +
    ' documented assets across five layers.</p></div></div><a class="mini-map" href="#atlas" aria-label="Open infrastructure atlas" id="map-preview"><div class="pad">Loading map…</div></a>' +
    mapLegend() +
    '<p class="caption">Locations are generalised. Select an asset in the atlas to see the source and location precision.</p><div class="actions"><a class="button tonal" href="#atlas">' +
    icon('map') +
    'Open atlas</a></div></section></div>' +
    '<section class="section" aria-labelledby="founders-preview"><div class="section-title"><h2 id="founders-preview">Entrepreneur hub</h2><a href="#founders" class="text-button">Compare business routes</a></div>' +
    routeCards() +
    '</section>';
  const metric = find<HTMLSelectElement>('#metric');
  const geography = find<HTMLSelectElement>('#geography');
  metric.value = chart.metric;
  geography.value = chart.geography;
  metric.addEventListener('change', () => {
    chart.metric = metric.value;
    const valid = metricById(chart.metric).rows.filter(isPublished);
    const latest = valid.at(-1) as PublishedObservation;
    chart.start = valid.at(-2)?.period || latest.period;
    chart.end = latest.period;
    chart.brief = false;
    updateComparisonOptions();
    updateChart();
  });
  geography.addEventListener('change', () => {
    chart.geography = geography.value;
    chart.brief = false;
    updateChart();
  });
  for (const [field, id] of comparisonFields) {
    const select = find<HTMLSelectElement>('#' + id);
    select.addEventListener('change', () => {
      chart[field] = select.value;
      chart.brief = false;
      updateChart();
    });
  }
  updateComparisonOptions();
  updateChart();
  loadBoundaries()
    .then(() => {
      if (currentPage === 'overview')
        find('#map-preview').innerHTML = mapSvg(data.gis.assets, 1, undefined, false);
    })
    .catch(() => {
      const el = document.querySelector('#map-preview');
      if (el) el.textContent = 'Open the atlas to browse asset records.';
    });
}
const comparisonFields = [
  ['start', 'from'],
  ['end', 'to'],
] as const;
function updateComparisonOptions() {
  const rows = metricById(chart.metric).rows.filter(isPublished);
  const latest = rows.at(-1) as PublishedObservation;
  if (!rows.some((row) => row.period === chart.end)) chart.end = latest.period;
  if (!rows.some((row) => row.period === chart.start)) chart.start = (rows.at(-2) || latest).period;
  const opts = rows
    .map((row) => '<option value="' + row.period + '">' + periodText(row.period) + '</option>')
    .join('');
  for (const [field, id] of comparisonFields) {
    const el = find<HTMLSelectElement>('#' + id);
    el.innerHTML = opts;
    el.value = chart[field] as string;
  }
}
function chartSvg(metric: Metric, comparison: Comparison = chart) {
  const rows = metric.rows.filter(isPublished);
  const first = rows[0],
    last = rows.at(-1);
  if (!first || !last) return '';
  const w = 620,
    h = 240,
    l = 60,
    r = 14,
    t = 16,
    b = 40;
  const values = rows.map((row) => row.value);
  const lo = Math.min(...values),
    hi = Math.max(...values);
  const step = Math.pow(10, Math.floor(Math.log10(Math.max(1, (hi - lo) / 3))));
  const unit = step * Math.ceil(Math.max(1, (hi - lo) / 4) / step);
  const floor = Math.floor(lo / unit) * unit;
  const ceil = Math.ceil(hi / unit) * unit + unit / 5;
  const firstMonth = periodIndex(first.period),
    lastMonth = periodIndex(last.period);
  const x = (row: Observation) =>
    l +
    ((periodIndex(row.period) - firstMonth) * (w - l - r)) / Math.max(1, lastMonth - firstMonth);
  const y = (v: number) => t + ((ceil - v) * (h - t - b)) / (ceil - floor);
  // A segment is a run of months without a gap: its first month, its last and all its rows.
  const segments: { from: Observation; to: Observation; rows: PublishedObservation[] }[] = [];
  for (const row of rows) {
    const segment = segments.at(-1);
    if (!segment || periodIndex(row.period) - periodIndex(segment.to.period) > 1)
      segments.push({ from: row, to: row, rows: [row] });
    else {
      segment.rows.push(row);
      segment.to = row;
    }
  }
  const path = (segment: PublishedObservation[]) =>
    segment
      .map((row, i) => (i === 0 ? 'M' : 'L') + x(row).toFixed(1) + ' ' + y(row.value).toFixed(1))
      .join(' ');
  const draw = segments
    .map(
      (segment) =>
        '<path class="chart-area" d="' +
        path(segment.rows) +
        ' L ' +
        x(segment.to) +
        ' ' +
        (h - b) +
        ' L ' +
        x(segment.from) +
        ' ' +
        (h - b) +
        ' Z"/><path class="chart-line" d="' +
        path(segment.rows) +
        '"/>',
    )
    .join('');
  const labelInterval = Math.max(1, Math.ceil(rows.length / 11));
  const multiYear = first.period.slice(0, 4) !== last.period.slice(0, 4);
  const ticks = [];
  for (let v = floor; v < ceil; v += unit)
    ticks.push(
      '<line class="chart-grid" x1="' +
        l +
        '" x2="' +
        (w - r) +
        '" y1="' +
        y(v) +
        '" y2="' +
        y(v) +
        '"/><text x="' +
        (l - 9) +
        '" y="' +
        (y(v) + 4) +
        '" text-anchor="end">' +
        number(v, 0) +
        '</text>',
    );
  const marks = rows
    .map((row, i) => {
      const picked = row.period === comparison.start || row.period === comparison.end;
      const cx = x(row),
        cy = y(row.value);
      const sparse = !multiYear || i % labelInterval === 0;
      const label = multiYear
        ? periodText(row.period).replace(/ 20/, ' ’')
        : periodText(row.period).slice(0, 3);
      return (
        (picked
          ? '<line class="compare-line" x1="' +
            cx +
            '" x2="' +
            cx +
            '" y1="' +
            cy +
            '" y2="' +
            (h - b) +
            '"/>'
          : '') +
        '<circle class="' +
        (picked ? 'compare-dot' : 'historic-dot') +
        (row.period === comparison.start && comparison.start !== comparison.end
          ? ' chart-start'
          : '') +
        '" cx="' +
        cx +
        '" cy="' +
        cy +
        '" r="' +
        (picked ? 5.5 : 2.8) +
        '"><title>' +
        periodText(row.period) +
        ' · ' +
        number(row.value) +
        ' ' +
        esc(metric.unit) +
        ' · ' +
        esc(row.status) +
        '</title></circle>' +
        (sparse
          ? '<text class="' +
            (picked ? 'chart-selected' : '') +
            '" x="' +
            cx +
            '" y="' +
            (h - 14) +
            '" text-anchor="middle">' +
            label +
            '</text>'
          : '')
      );
    })
    .join('');
  return (
    '<div class="chart-frame"><svg viewBox="0 0 ' +
    w +
    ' ' +
    h +
    '" role="img" aria-label="' +
    esc(metric.name) +
    ' monthly line chart. See the values below for each reported month."><defs><linearGradient id="chart-fill" x2="0" y2="1"><stop stop-color="#8bd0b0" stop-opacity=".38"/><stop offset="1" stop-color="#dff4eb" stop-opacity=".35"/></linearGradient></defs>' +
    ticks.join('') +
    '<line class="axis" x1="' +
    l +
    '" x2="' +
    (w - r) +
    '" y1="' +
    (h - b) +
    '" y2="' +
    (h - b) +
    '"/>' +
    draw +
    marks +
    '</svg></div>'
  );
}
function updateChart() {
  const content = find('#chart-content');
  const metric = metricById(chart.metric);
  if (chart.geography !== 'Nigeria') {
    content.innerHTML =
      '<div class="brief-box" role="status"><strong>Comparable state data is unavailable</strong><p>Choose Nigeria to compare the official series. The atlas shows selected assets with provenance and geography.</p><a href="#atlas">Explore infrastructure by location</a></div>';
    return;
  }
  // The menus offer published months only.
  const published = metric.rows.filter(isPublished);
  const start = published.find((row) => row.period === chart.start) as PublishedObservation;
  const end = published.find((row) => row.period === chart.end) as PublishedObservation;
  const chartSources = [...new Set(published.map((row) => sourceFor(metric, row)))];
  const briefSources = [...new Set([sourceFor(metric, start), sourceFor(metric, end)])];
  const caveats = [...new Set(briefSources.map((item) => item.gaps))].join(' ');
  const delta = end.value - start.value;
  const signed = (delta > 0 ? '+' : '') + number(delta);
  const pct = start.value
    ? (delta > 0 ? '+' : '') + number((delta / start.value) * 100) + '%'
    : 'Percentage unavailable from a zero baseline';
  const summary =
    periodText(start.period) +
    ' to ' +
    periodText(end.period) +
    ' · ' +
    signed +
    ' ' +
    metric.unit +
    ' (' +
    pct +
    ')';
  content.innerHTML =
    chartSvg(metric) +
    '<div class="chart-note" role="status">' +
    icon('info') +
    '<span>' +
    esc(summary) +
    '</span></div>' +
    '<p class="chart-source">' +
    esc(metric.unit) +
    ' · ' +
    chartSources
      .map((item) => link(item.url, 'NUPRC source report') + ' (' + esc(item.period) + ')')
      .join(' · ') +
    '</p>' +
    '<div class="actions"><button type="button" class="button" id="export-series">' +
    icon('download') +
    'Export chart CSV</button><button type="button" class="button" id="brief-series" aria-pressed="' +
    chart.brief +
    '">' +
    icon('file') +
    (chart.brief ? 'Hide briefing' : 'Generate briefing') +
    '</button></div>' +
    (chart.brief
      ? '<div class="brief-box" id="brief-note"><strong>Briefing · ' +
        esc(metric.name) +
        '</strong><p>' +
        esc(summary) +
        '. The reported figures were ' +
        number(start.value) +
        ' and ' +
        number(end.value) +
        ' ' +
        esc(metric.unit) +
        ', respectively.</p><p>' +
        esc(metric.description) +
        ' ' +
        esc(caveats) +
        '</p><p>' +
        briefSources.map((item) => link(item.url, item.title)).join(' · ') +
        '</p><button class="text-button" id="export-brief" type="button">Download briefing</button></div>'
      : '') +
    '<details class="text-details"><summary>Definitions, reporting status and values</summary><p class="small">' +
    esc(metric.description) +
    ' ' +
    esc(chartSources.map((item) => item.gaps).join(' ')) +
    '</p><div class="table-scroll"><table class="data-table"><thead><tr><th>Period</th><th>Value (' +
    esc(metric.unit) +
    ')</th><th>Status</th></tr></thead><tbody>' +
    metric.rows
      .map(
        (row) =>
          '<tr><td>' +
          periodText(row.period) +
          '</td><td>' +
          (row.value === null ? 'Unavailable' : number(row.value)) +
          '</td><td>' +
          esc(row.status) +
          '</td></tr>',
      )
      .join('') +
    '</tbody></table></div></details>';
  paintIcons(content);
  find('#export-series').addEventListener('click', () => exportCsv(metric));
  find('#brief-series').addEventListener('click', () => {
    chart.brief = !chart.brief;
    updateChart();
    find('#brief-series').focus();
  });
  document
    .querySelector('#export-brief')
    ?.addEventListener('click', () =>
      download(
        'petroleum-briefing.txt',
        metric.name +
          '\n' +
          summary +
          '\n\nReported values: ' +
          number(start.value) +
          ' and ' +
          number(end.value) +
          ' ' +
          metric.unit +
          '.\n' +
          metric.description +
          '\n' +
          caveats +
          '\n' +
          briefSources.map((item) => item.title + '\n' + item.url).join('\n') +
          '\n',
        'text/plain;charset=utf-8',
      ),
    );
}
const csvCell = (value: unknown) => '"' + String(value ?? '').replaceAll('"', '""') + '"';
function exportCsv(metric: Metric) {
  const head = [
    'metric',
    'period',
    'geography',
    'value',
    'unit',
    'status',
    'selected_for_comparison',
    'source_publisher',
    'source_url',
    'source_publication',
    'source_reporting_period',
    'method',
    'gaps',
    'reuse',
    'refresh_frequency',
    'revision_note',
  ];
  const rows = metric.rows.map((row) => {
    const s = sourceFor(metric, row);
    return [
      metric.name,
      row.period,
      metric.geography,
      row.value,
      metric.unit,
      row.status,
      row.period === chart.start || row.period === chart.end,
      s.publisher,
      s.url,
      s.published,
      s.period,
      s.method,
      s.gaps,
      s.reuse,
      s.frequency,
      row.revisionNote,
    ];
  });
  download(
    'petroleum-' + chart.metric + '.csv',
    [head, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n',
    'text/csv;charset=utf-8',
  );
}
function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function loadBoundaries() {
  mapPromise ||= fetch('/data/nigeria-adm1.geojson')
    .then((response) => {
      if (!response.ok) throw Error('Map data unavailable');
      return response.json() as Promise<Boundaries>;
    })
    .then((json) => {
      boundaries = json;
      return json;
    })
    .catch((error) => {
      mapPromise = undefined;
      throw error;
    });
  return mapPromise;
}
function mapLegend() {
  return (
    '<div class="legend" aria-label="Map legend">' +
    data.gis.layers
      .map(
        (layer) =>
          '<span><i class="swatch" style="--swatch:' +
          colours[layer.id] +
          '"></i>' +
          esc(layer.label) +
          '</span>',
      )
      .join('') +
    '</div>'
  );
}
const project = ([longitude, latitude]: Position): [x: number, y: number] => [
  (longitude - 2.48) * 48 + 17,
  (14.02 - latitude) * 48 + 9,
];
const mapPath = (coordinates: Position[], closed = false) =>
  coordinates
    .map(
      (point, index) =>
        (index === 0 ? 'M' : 'L') +
        project(point)
          .map((value) => value.toFixed(1))
          .join(' '),
    )
    .join(' ') + (closed ? 'Z' : '');
function mapSvg(assets: Asset[], zoom: number, selected: Asset | undefined, interactive: boolean) {
  if (!boundaries) return '';
  const width = 632,
    height = 507;
  const [cx, cy] = selected ? project(selected.point) : [width / 2, height / 2];
  const vw = width / zoom,
    vh = height / zoom;
  const viewX = Math.min(width - vw, Math.max(0, cx - vw / 2)),
    viewY = Math.min(height - vh, Math.max(0, cy - vh / 2));
  const selectedStates = selected?.states || [];
  const listedStates = new Set(data.gis.assets.flatMap((asset) => asset.states));
  let grid = '';
  for (let lon = 3; lon <= 14; lon += 2) {
    const [x] = project([lon, 0]);
    grid += '<line class="grid" x1="' + x + '" x2="' + x + '" y1="0" y2="' + height + '"/>';
  }
  for (let lat = 4; lat <= 14; lat += 2) {
    const [, y] = project([0, lat]);
    grid += '<line class="grid" x1="0" x2="' + width + '" y1="' + y + '" y2="' + y + '"/>';
  }
  const states = boundaries.features
    .map((feature) => {
      const rings =
        feature.geometry.type === 'MultiPolygon'
          ? feature.geometry.coordinates.flat()
          : feature.geometry.coordinates;
      const name = feature.properties.name;
      return (
        '<path class="state' +
        (listedStates.has(name) ? ' oil-state' : '') +
        (selectedStates.includes(name) ? ' highlight' : '') +
        '" fill-rule="evenodd" d="' +
        rings.map((ring) => mapPath(ring, true)).join(' ') +
        '">' +
        (interactive ? '<title>' + esc(name) + '</title>' : '') +
        '</path>'
      );
    })
    .join('');
  const routes = assets
    .map((asset) => (asset.route ? '<path class="route" d="' + mapPath(asset.route) + '"/>' : ''))
    .join('');
  const pins = [
    ...assets.filter((asset) => asset.id !== selected?.id),
    ...assets.filter((asset) => asset.id === selected?.id),
  ]
    .map((asset) => {
      const [x, y] = project(asset.point);
      const active = asset.id === selected?.id;
      return (
        '<g class="pin-group"' +
        (interactive
          ? ' role="button" tabindex="0" aria-label="' +
            esc(asset.name + ' · ' + asset.precision) +
            '" aria-pressed="' +
            active +
            '" data-pin="' +
            asset.id +
            '"'
          : '') +
        '>' +
        '<circle cx="' +
        x +
        '" cy="' +
        y +
        '" r="' +
        (interactive ? 12 : 10) / zoom +
        '" fill="transparent"/>' +
        '<circle class="pin' +
        (active ? ' pin-selected' : '') +
        '" cx="' +
        x +
        '" cy="' +
        y +
        '" r="' +
        (active ? 7.8 : 6.2) / zoom +
        '" fill="' +
        colours[asset.layer] +
        '"/>' +
        (interactive ? '<title>' + esc(asset.name) + '</title>' : '') +
        '</g>'
      );
    })
    .join('');
  return (
    '<svg class="map-svg" viewBox="' +
    [viewX, viewY, vw, vh].join(' ') +
    '" role="' +
    (interactive ? 'group' : 'img') +
    '" aria-label="Nigeria map with 36 states, FCT and selected public petroleum assets">' +
    grid +
    states +
    '<text x="348" y="130" class="country-label">NIGERIA</text><text x="113" y="467" class="water-label">Gulf of Guinea</text>' +
    routes +
    pins +
    '</svg>'
  );
}
function renderAtlas(detail: string | undefined) {
  const found = data.gis.assets.find((item) => item.id === detail);
  if (found) {
    atlas.asset = found.id;
    atlas.layers.add(found.layer);
    atlas.query = '';
    atlas.sector = 'All sectors';
  } else if (detail && detail !== 'all') {
    const requested = detail === 'gas' ? ['processing', 'pipeline'] : [detail];
    atlas.layers = new Set(requested.filter((id) => id in colours));
    if (!atlas.layers.size) atlas.layers = new Set(Object.keys(colours));
    atlas.asset = '';
    atlas.query = '';
    atlas.sector = 'All sectors';
  } else if (detail === 'all') {
    atlas.layers = new Set(Object.keys(colours));
    atlas.asset = '';
    atlas.query = '';
    atlas.sector = 'All sectors';
    atlas.zoom = 1;
  }
  main.innerHTML =
    mast(
      'GIS & asset directory',
      'Infrastructure atlas',
      'Browse selected public records across upstream, midstream and downstream. The list remains usable when the map is turned off.',
    ) +
    '<div class="atlas-grid"><section class="card pad"><div class="card-head"><div><h2>National asset map</h2><p>36 states and the Federal Capital Territory</p></div><button id="map-toggle" class="button" type="button" aria-pressed="' +
    atlas.listOnly +
    '">' +
    (atlas.listOnly ? 'Show map' : 'List only') +
    '</button></div>' +
    '<fieldset class="layers"><legend>Map and list layers</legend>' +
    data.gis.layers
      .map(
        (layer) =>
          '<label><input type="checkbox" value="' +
          layer.id +
          '" ' +
          (atlas.layers.has(layer.id) ? 'checked' : '') +
          '> ' +
          esc(layer.label) +
          '</label>',
      )
      .join('') +
    '</fieldset>' +
    '<div id="atlas-panel"></div>' +
    mapLegend() +
    '<p class="caption">' +
    esc(data.gis.boundary.credit) +
    ' ' +
    link(data.gis.boundary.licenseUrl, data.gis.boundary.license) +
    '</p></section>' +
    '<section class="card pad" aria-labelledby="list-title"><h2 id="list-title">Asset directory</h2><div class="field"><label for="asset-search">Find by asset, state or area</label><input class="atlas-search" id="asset-search" type="search" value="' +
    esc(atlas.query) +
    '" autocomplete="off" placeholder="e.g. ANOH or Rivers"></div>' +
    '<div class="field"><label for="asset-sector">Sector</label><select id="asset-sector">' +
    ['All sectors', 'Upstream', 'Midstream', 'Downstream']
      .map(
        (item) => '<option' + (item === atlas.sector ? ' selected' : '') + '>' + item + '</option>',
      )
      .join('') +
    '</select></div>' +
    '<p id="asset-count" class="caption" role="status"></p><div id="asset-list" class="asset-list"></div><div id="asset-profile"></div></section></div>';
  const search = find<HTMLInputElement>('#asset-search');
  search.addEventListener('input', () => {
    atlas.query = search.value;
    updateAtlas();
  });
  const sector = find<HTMLSelectElement>('#asset-sector');
  sector.addEventListener('change', () => {
    atlas.sector = sector.value;
    updateAtlas();
  });
  const toggle = find('#map-toggle');
  toggle.addEventListener('click', () => {
    atlas.listOnly = !atlas.listOnly;
    toggle.textContent = atlas.listOnly ? 'Show map' : 'List only';
    toggle.setAttribute('aria-pressed', String(atlas.listOnly));
    updateAtlas();
  });
  for (const box of document.querySelectorAll<HTMLInputElement>('.layers input'))
    box.addEventListener('change', () => {
      if (box.checked) atlas.layers.add(box.value);
      else atlas.layers.delete(box.value);
      updateAtlas();
    });
  updateAtlas();
}
function atlasAssets() {
  const query = atlas.query.toLowerCase().trim();
  return data.gis.assets.filter(
    (asset) =>
      atlas.layers.has(asset.layer) &&
      (atlas.sector === 'All sectors' || atlas.sector === asset.sector) &&
      [asset.name, asset.geography, asset.sector, ...asset.states]
        .join(' ')
        .toLowerCase()
        .includes(query),
  );
}
function updateAtlas() {
  if (currentPage !== 'atlas') return;
  const assets = atlasAssets();
  const asset = assets.find((item) => item.id === atlas.asset);
  const panel = find('#atlas-panel');
  if (atlas.listOnly)
    panel.innerHTML =
      '<p class="caption">Map hidden. Search and select assets in the directory.</p>';
  else if (!boundaries) {
    panel.innerHTML = '<p class="caption" role="status">Loading map…</p>';
    loadBoundaries()
      .then(() => updateAtlas())
      .catch(() => {
        const el = document.querySelector('#atlas-panel');
        if (el && !atlas.listOnly)
          el.innerHTML =
            '<p class="caption">Boundaries are unavailable. Browse the asset directory.</p>';
      });
  } else {
    panel.innerHTML =
      '<div class="map-panel">' +
      mapSvg(assets, atlas.zoom, asset, true) +
      '<div class="zoom"><button type="button" aria-label="Zoom in" class="icon-button" data-zoom="in" ' +
      (atlas.zoom >= 2.4 ? 'disabled' : '') +
      '>+</button><button type="button" aria-label="Zoom out" class="icon-button" data-zoom="out" ' +
      (atlas.zoom <= 1 ? 'disabled' : '') +
      '>−</button></div></div>';
    for (const pin of panel.querySelectorAll<SVGGElement>('[data-pin]')) {
      const choose = () => {
        atlas.asset = pin.dataset['pin'] as string;
        updateAtlas();
        document.querySelector<SVGGElement>('[data-pin="' + atlas.asset + '"]')?.focus();
      };
      pin.addEventListener('click', choose);
      pin.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          choose();
        }
      });
    }
    for (const button of panel.querySelectorAll<HTMLElement>('[data-zoom]'))
      button.addEventListener('click', () => {
        atlas.zoom = Math.max(
          1,
          Math.min(
            2.4,
            Math.round((atlas.zoom + (button.dataset['zoom'] === 'in' ? 0.35 : -0.35)) * 100) / 100,
          ),
        );
        updateAtlas();
        (
          panel.querySelector<HTMLElement>(
            '[data-zoom="' + button.dataset['zoom'] + '"]:enabled',
          ) || panel.querySelector<HTMLElement>('[data-zoom]:enabled')
        )?.focus();
      });
  }
  find('#asset-count').textContent =
    assets.length + ' of ' + data.gis.assets.length + ' public records';
  const list = find('#asset-list');
  const position = list.scrollTop;
  list.innerHTML = assets.length
    ? assets
        .map(
          (item) =>
            '<button type="button" class="asset-button" data-asset="' +
            item.id +
            '" aria-pressed="' +
            (asset?.id === item.id) +
            '"><i class="swatch" style="--swatch:' +
            colours[item.layer] +
            '"></i><span><strong>' +
            esc(item.name) +
            '</strong><small>' +
            esc(item.geography) +
            ' · ' +
            esc(item.precision) +
            '</small></span></button>',
        )
        .join('')
    : '<p class="empty">No assets match. Change the search or enable more layers.</p>';
  list.scrollTop = position;
  for (const button of list.querySelectorAll<HTMLElement>('[data-asset]'))
    button.addEventListener('click', () => {
      atlas.asset = button.dataset['asset'] as string;
      updateAtlas();
      list.querySelector<HTMLElement>('[data-asset="' + atlas.asset + '"]')?.focus();
    });
  const profile = find('#asset-profile');
  profile.innerHTML = asset
    ? '<article class="asset-profile" aria-label="Selected asset profile"><h3>' +
      esc(asset.name) +
      '</h3><span class="tag confirmed">Reported location</span> <span class="tag approximate">' +
      esc(asset.precision) +
      '</span><p>' +
      esc(asset.sector) +
      ' · ' +
      esc(asset.geography) +
      '</p><p>' +
      esc(asset.description) +
      '</p><p class="small">The source names the general location. The map geometry is generalised.</p><p>' +
      link(asset.url, asset.sourceName + ' · ' + asset.sourcePeriod) +
      '</p>' +
      (asset.sourceLinks || [])
        .map(
          (item) => '<p>' + link(item.url, item.sourceName) + ' · ' + esc(item.supports) + '</p>',
        )
        .join('') +
      '</article>'
    : '<p class="caption">Select a map marker or list entry for the asset’s source and location precision.</p>';
}
function costRange([low, high]: Range) {
  const short = (value: number) =>
    value >= 1000000 ? '₦' + value / 1000000 + 'm' : '₦' + value / 1000 + 'k';
  return short(low) + '–' + short(high);
}
function routeCards() {
  return (
    '<div class="path-grid">' +
    data.founders.routes
      .map(
        (route) =>
          '<article class="card path-card"><span class="tag">' +
          esc(route.capital) +
          '</span><h3>' +
          esc(route.name) +
          '</h3><p>' +
          esc(route.promise) +
          '</p><p class="small">Startup planning range · ' +
          costRange(route.startup_ngn) +
          '</p><a href="#founders/' +
          esc(route.id) +
          '">Read roadmap <span class="sr-only">for ' +
          esc(route.name) +
          '</span></a></article>',
      )
      .join('') +
    '</div>'
  );
}
function renderFounders(detail: string | undefined) {
  const route = data.founders.routes.find((item) => item.id === detail);
  if (!route) {
    main.innerHTML =
      mast(
        'Business roadmaps',
        'Entrepreneur hub',
        'Compare three routes into Nigeria’s petroleum value chain and choose a first-customer experiment.',
      ) +
      '<div class="founder-hero"><div><h2>Start with a customer problem</h2><p>Compare startup and working capital, the evidence to collect, and what you need in place before you can sell.</p></div><span class="tag">Estimates · ' +
      humanDate(data.founders.estimate_as_of) +
      '</span></div>' +
      routeCards() +
      '<section class="card pad section"><h2>Compare costs and entry points</h2><div class="table-scroll"><table class="data-table"><thead><tr><th>Business route</th><th>Startup</th><th>Working capital</th><th>First-customer strategy</th></tr></thead><tbody>' +
      data.founders.routes
        .map(
          (route) =>
            '<tr><td><a href="#founders/' +
            route.id +
            '">' +
            esc(route.name) +
            '</a></td><td>' +
            costRange(route.startup_ngn) +
            '</td><td>' +
            costRange(route.working_capital_ngn) +
            '</td><td>' +
            esc(route.first_customer) +
            '</td></tr>',
        )
        .join('') +
      '</tbody></table></div><p class="caption">' +
      esc(data.founders.estimate_method) +
      '</p></section>';
    return;
  }
  const targets: Record<string, string> = {
    'gas-logistics-software': 'gas',
    'oilfield-equipment-maintenance': 'terminal',
    'lpg-distribution': 'bonny',
  };
  const target = targets[route.id];
  const step = (title: string, text: string) =>
    '<section class="roadmap-step"><h3>' + title + '</h3><p>' + esc(text) + '</p></section>';
  main.innerHTML =
    mast(
      'Entrepreneur roadmap',
      esc(route.name),
      esc(route.promise),
      '<a class="button" href="#founders">Compare all routes</a>',
    ) +
    '<div class="founder-detail"><article class="card pad"><h2>From idea to first customer</h2>' +
    step('Customers and business model', route.target_customers) +
    step('Validate demand', route.validation) +
    step('Prepare to launch', route.launch) +
    step('Pursue a first paid engagement', route.first_customer) +
    step('Equipment, software and partners', route.equipment_and_partners) +
    step('Permits and local content', route.regulation) +
    step('Safety and operating responsibilities', route.safety) +
    '<section class="roadmap-step"><h3>Use the intelligence</h3><p>' +
    esc(route.intelligence_link) +
    '</p><a class="button tonal" href="#atlas/' +
    target +
    '">Explore related infrastructure</a></section></article>' +
    '<aside class="card pad"><h2>Capital and assumptions</h2><div class="costs"><div>Startup <b>' +
    costRange(route.startup_ngn) +
    '</b></div><div>Working capital <b>' +
    costRange(route.working_capital_ngn) +
    '</b></div></div>' +
    '<p class="small">Illustrative planning allowances · ' +
    humanDate(data.founders.estimate_as_of) +
    '</p><table class="amount-table"><thead><tr><th scope="col">Startup allowance</th><th scope="col">₦m</th></tr></thead><tbody>' +
    route.startup_items_m_ngn
      .map(
        ([name, low, high]) =>
          '<tr><td>' + esc(name) + '</td><td>' + low + '–' + high + '</td></tr>',
      )
      .join('') +
    '</tbody></table><p class="caption">' +
    esc(route.working_capital_basis) +
    '</p><p class="caption">' +
    esc(route.cost_basis_note) +
    '</p><p class="caption">' +
    esc(data.founders.estimate_method) +
    '</p><hr><h3>Official guidance and benchmarks</h3><ul class="document-list">' +
    route.source_ids
      .map((id) => {
        const source = data.founders.sources[id] as GuidanceSource;
        return (
          '<li>' +
          link(source.url, source.title) +
          '<br><small>' +
          esc(source.date) +
          ' · ' +
          esc(source.caveat) +
          '</small></li>'
        );
      })
      .join('') +
    '</ul></aside></div>';
}
const samples = [
  'Compare oil and condensate in October and November 2026',
  'Chart domestic gas sales in July and August 2026',
  'Draft a briefing on crude oil in November 2026',
  'What does MMSCF mean?',
  'Where are the gas processing plants?',
  'How much oil did each state produce?',
];
function renderAssistant() {
  main.innerHTML =
    mast(
      'Ask the evidence',
      'Evidence assistant',
      'Ask about published figures, compare two months, find infrastructure, or draft a short briefing.',
    ) +
    '<div class="assistant-grid"><section class="card pad"><div class="card-head"><div><h2>Ask a question</h2><p>Answers are generated from the pilot’s public records and definitions.</p></div><span class="tag" id="role-state">Public data</span></div>' +
    '<form class="assistant-form" id="question-form"><div class="field"><label for="question">Your question</label><textarea id="question" maxlength="420" required placeholder="How did oil production change in November?"></textarea></div><button type="submit" class="button primary" id="ask-button">' +
    icon('sparkle') +
    'Ask</button></form><div class="assistant-result" id="answer" aria-live="polite"></div></section>' +
    '<aside class="card pad"><h2>Try a question</h2><div class="assistant-samples">' +
    samples
      .map(
        (sample, i) =>
          '<button class="button" type="button" data-sample="' +
          i +
          '">' +
          esc(sample) +
          '</button>',
      )
      .join('') +
    '</div><p class="caption">The pilot uses text matching and read-only queries. Answers cover the built-in datasets. Data permissions apply on the server.</p></aside></div>';
  const field = find<HTMLTextAreaElement>('#question');
  if (lastAnswer) {
    field.value = lastAnswer.question;
    showAnswer(lastAnswer.result);
  }
  const form = find<HTMLFormElement>('#question-form');
  for (const button of document.querySelectorAll<HTMLElement>('[data-sample]'))
    button.addEventListener('click', () => {
      field.value = samples[Number(button.dataset['sample'])] as string;
      form.requestSubmit();
    });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const question = field.value.trim();
    if (!question) {
      field.focus();
      return;
    }
    const ask = find<HTMLButtonElement>('#ask-button');
    ask.disabled = true;
    find('#answer').innerHTML = '<p role="status" class="small">Checking the pilot’s evidence…</p>';
    try {
      const result = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      });
      const payload = (await result.json()) as Answer & { error?: string };
      if (!result.ok) throw Error(payload.error);
      lastAnswer = { question, result: payload };
      if (form.isConnected) showAnswer(payload);
    } catch (error) {
      if (form.isConnected)
        find('#answer').textContent =
          (error as Error).message ||
          'The assistant is unavailable. The dashboard and sources are still usable.';
    } finally {
      ask.disabled = false;
    }
  });
  fetch('/api/permissions')
    .then((response) => response.json() as Promise<{ role: string }>)
    .then(({ role }) => {
      const el = document.querySelector('#role-state');
      if (el && role === 'reviewer') el.textContent = 'Reviewer';
    })
    .catch(() => {});
}
function showAnswer(answer: Answer) {
  const metric = answer.metric ? metricById(answer.metric) : undefined;
  const el = find('#answer');
  el.innerHTML =
    '<h3>' +
    esc(answer.title) +
    '</h3>' +
    answer.lines
      .map(
        (item) =>
          '<div class="answer-line"><strong>' +
          esc(item.type) +
          '</strong><p>' +
          esc(item.text) +
          '</p></div>',
      )
      .join('') +
    (answer.chart && metric
      ? chartSvg(metric, {
          start: answer.periods?.[0],
          end: answer.periods?.[1],
        })
      : '') +
    (answer.sources.length
      ? '<div><strong>Evidence</strong><ul class="document-list">' +
        answer.sources
          .map((item) => '<li>' + link(item.url, item.title) + ' · ' + esc(item.period) + '</li>')
          .join('') +
        '</ul></div>'
      : '') +
    '<div class="assistant-return actions">' +
    (answer.metric
      ? '<button id="answer-chart" class="button tonal" type="button">Open matching chart</button>'
      : '') +
    (answer.atlas
      ? '<a href="#atlas/' + esc(answer.atlas) + '" class="button tonal">View in atlas</a>'
      : '') +
    (answer.title.startsWith('Briefing')
      ? '<button id="save-answer" type="button" class="button">Download briefing</button>'
      : '') +
    '</div>';
  document.querySelector('#answer-chart')?.addEventListener('click', () => {
    if (!answer.metric || !metric) return;
    const rows = metric.rows.filter(isPublished);
    const latest = rows.at(-1) as PublishedObservation;
    const [start, end] = answer.periods || [];
    chart = {
      metric: answer.metric,
      geography: 'Nigeria',
      start: start || (rows.at(-2) || latest).period,
      end: end || start || latest.period,
      brief: false,
    };
    location.hash = '#overview';
  });
  document
    .querySelector('#save-answer')
    ?.addEventListener('click', () =>
      download(
        'petroleum-evidence-briefing.txt',
        [
          answer.title,
          ...answer.lines.map((item) => item.type + ' — ' + item.text),
          ...answer.sources.map((item) => item.title + ' · ' + item.period + '\n' + item.url),
        ].join('\n\n'),
        'text/plain;charset=utf-8',
      ),
    );
}
function renderSources() {
  const cards = Object.values(data.sources)
    .map(
      (source) =>
        '<article class="card source-item"><span class="tag">' +
        esc(source.geography) +
        '</span><h3>' +
        link(source.url, source.title) +
        '</h3><p>' +
        esc(source.method) +
        '</p><p class="meta">' +
        esc(source.published) +
        ' · ' +
        esc(source.period) +
        '</p><p class="meta">' +
        esc(source.units) +
        ' · ' +
        esc(source.frequency) +
        '</p><p>' +
        esc(source.gaps) +
        '</p><p class="meta">' +
        esc(source.reuse) +
        '</p>' +
        (source.catalogue ? '<p>' + link(source.catalogue, 'Report catalogue') + '</p>' : '') +
        '</article>',
    )
    .join('');
  main.innerHTML =
    mast(
      'Provenance and coverage',
      'Sources &amp; methods',
      'Find publication dates, reporting periods, definitions and gaps behind the dashboard and atlas.',
    ) +
    '<div class="sources-grid">' +
    cards +
    '</div>' +
    '<section class="card pad section"><h2>Data dictionary</h2><div class="table-scroll"><table class="data-table"><thead><tr><th>Field</th><th>Definition</th></tr></thead><tbody>' +
    Object.entries(data.metrics)
      .map(
        ([id, metric]) =>
          '<tr><td>' +
          esc(id) +
          ' · ' +
          esc(metric.name) +
          '</td><td>' +
          esc(metric.description) +
          ' Unit: ' +
          esc(metric.unit) +
          '.</td></tr>',
      )
      .join('') +
    '<tr><td>period, geography</td><td>Calendar month (YYYY-MM) and national geography for production or sales.</td></tr><tr><td>value, status</td><td>Reported value or null. Status may be reported, provisional, revised or missing. Zero is a recorded value. Revised is reserved for documented replacements.</td></tr><tr><td>point, route, precision</td><td>Approximate WGS84 anchor or schematic corridor, with the precision stated in each asset profile.</td></tr><tr><td>source and method</td><td>Publisher, direct URL, publication date, covered period, geography, unit, caveats, reuse and update cadence.</td></tr></tbody></table></div></section>' +
    '<section class="card pad section"><h2>Reconciliation and coverage</h2><p class="subheading">' +
    esc(data.reconciliation) +
    '</p><p class="subheading">Oil and gas cover different periods. National production data cannot be allocated to states from terminal or stream names. The atlas contains selected public examples and does not measure site status or market share.</p>' +
    '<div class="actions"><a class="button" href="/data/public.json" download="petroleum-public-data.json">Download public dataset and metadata</a><a class="button" href="/data/nigeria-adm1.geojson" download="nigeria-adm1-pilot.geojson">Download boundary GeoJSON</a></div></section>';
}
paintIcons();
fetch('/data/public.json')
  .then((response) => {
    if (!response.ok) throw Error('Data unavailable');
    return response.json() as Promise<Dataset>;
  })
  .then((records) => {
    data = records;
    render();
  })
  .catch(() => {
    main.innerHTML =
      '<div class="card pad"><h1>Data unavailable</h1><p>Refresh the page to retry.</p><button class="button" id="reload" type="button">Refresh page</button></div>';
    find('#reload').addEventListener('click', () => location.reload());
  });
