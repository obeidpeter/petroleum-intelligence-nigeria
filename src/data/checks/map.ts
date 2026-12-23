// The states with their shapes, the layers of the map and the records on it.
import type { Asset, Layer } from '../schema.ts';
import { isInNigeriaBox, locate, nigeria } from '../geometry.ts';
import { checkUnique, fileOf, type Parsed, type Report } from './shared.ts';

/**
 * How far on the wrong side of a border a mark may lie, in degrees. The borders are simplified. The
 * mark of a region or a corridor is only near what it stands for.
 */
const borderTolerance = { site: 0.15, locality: 0.15, region: 0.5, corridor: 0.5 };
/** "Operating" needs a source from this day or later. */
const recentFrom = '2025-01-01';

export function checkStates({ states, boundary, boundaries, ground }: Parsed, report: Report) {
  const codes = new Set<string>();
  for (const { id, code } of states) {
    if (codes.has(code)) report('states.json', id, `the code ${code} is used twice`);
    codes.add(code);
  }
  if (ground)
    for (const { id } of states)
      if (!ground.states.some((state) => state.id === id))
        report('geo/ground.json', 'states', `has no "${id}"; run npm run ground`);
  if (!boundary || !boundaries) return;
  const areas = boundaries.features.map((feature) => feature.properties.name);
  const file = `geo/${boundary.localFile}`;
  if (areas.length !== boundary.unitCount)
    report(
      'geo/boundary.json',
      'unitCount',
      `is ${boundary.unitCount}, but ${file} has ${areas.length} areas`,
    );
  for (const { id, boundaryName } of states)
    if (!areas.includes(boundaryName))
      report('states.json', id, `${file} has no area named "${boundaryName}"`);
  areas.forEach((area, index) => {
    if (!states.some((state) => state.boundaryName === area))
      report(file, `features[${index}]`, `no state has the boundaryName "${area}"`);
    if (areas.indexOf(area) !== index)
      report(file, `features[${index}]`, `the area "${area}" appears twice`);
  });
}

/** The shape identifies a layer, and the colour its group. */
export function checkLayers({ layers }: Parsed, report: Report) {
  layers.forEach((layer, index) => {
    const find = (isWrong: (other: Layer) => boolean) => layers.slice(0, index).find(isWrong);
    const twin = find((other) => other.shape === layer.shape);
    if (twin) report('layers.json', `[${index}].shape`, `is the same as for ${twin.id}`);
    const mate = find((other) => other.group === layer.group && other.colour !== layer.colour);
    if (mate)
      report('layers.json', `[${index}].colour`, `differs from ${mate.id}, which is in its group`);
    const stranger = find((other) => other.group !== layer.group && other.colour === layer.colour);
    if (stranger)
      report(
        'layers.json',
        `[${index}].colour`,
        `is the same as for ${stranger.id}, which is in another group`,
      );
  });
}

export function checkAssets(data: Parsed, report: Report) {
  const sources = new Map(data.sources.map((source) => [source.id, source]));
  for (const asset of data.assets) {
    const file = fileOf('assets', asset);
    const tell = (field: string, message: string) => report(file, field, message);
    checkPosition(asset, tell);
    checkStatus(asset, tell);

    asset.related?.forEach((id, index) => {
      if (id === asset.id) tell(`related[${index}]`, 'a record cannot be related to itself');
    });
    checkUnique(asset.related ?? [], (index, id) =>
      tell(`related[${index}]`, `"${id}" is listed twice`),
    );
    if (asset.reviewBy <= asset.lastVerified) tell('reviewBy', 'is not after lastVerified');
  }

  type Tell = (field: string, message: string) => void;

  function checkPosition(asset: Asset, tell: Tell) {
    const { point, route, offshore, precision, location } = asset;
    const checkBox = (position: Asset['point'], field: string) => {
      if (!isInNigeriaBox(position))
        tell(
          field,
          `[${position.join(', ')}] is outside Nigeria (longitude ${nigeria.west} to ${nigeria.east}, latitude ${nigeria.south} to ${nigeria.north})`,
        );
    };
    checkBox(point, 'point');
    route?.forEach((position, index) => checkBox(position, `route[${index}]`));

    const isMeasured = location.method === 'stated' || location.method === 'open-data-point';
    if (isMeasured && !location.source)
      tell('location.source', `the method "${location.method}" needs a source`);
    if (precision === 'site' && !isMeasured)
      tell('precision', `a position found by "${location.method}" is not a site`);

    const areas = (data.boundaries?.features ?? []).map(({ geometry, properties }) => ({
      name: properties.name,
      ...locate(geometry, point),
    }));
    if (offshore) {
      if (asset.states.length) tell('states', 'an offshore record lies in no state');
      const state = areas.find((area) => area.inside && area.fromBorder > borderTolerance.site);
      if (state)
        tell('point', `[${point.join(', ')}] lies in ${state.name}, but the record is offshore`);
      return;
    }
    if (!asset.states.length) tell('states', 'an onshore record needs a state');
    const names = data.states
      .filter((state) => asset.states.includes(state.id))
      .map((state) => state.boundaryName);
    const distances = areas
      .filter((area) => names.includes(area.name))
      .map((area) => (area.inside ? 0 : area.fromBorder));
    const nearest = Math.min(...distances);
    if (distances.length && nearest > borderTolerance[precision])
      tell(
        'point',
        `[${point.join(', ')}] is ${nearest.toFixed(2)} degrees outside ${names.join(', ')}`,
      );
  }

  function checkStatus({ status, statusAsOf, evidence }: Asset, tell: Tell) {
    if ((status === 'not-stated') !== (statusAsOf === undefined))
      tell(
        'statusAsOf',
        statusAsOf ? 'has no status to date' : `the status "${status}" needs a date`,
      );
    // A source that could not be read has been reported already.
    if (status !== 'operating' || evidence.some(({ source }) => !sources.has(source))) return;
    const days = evidence.map(({ date, source }) => date ?? sources.get(source)?.publishedOn ?? '');
    if (days.every((day) => day < recentFrom))
      tell(
        'evidence',
        `the status "operating" needs a source dated ${recentFrom.slice(0, 4)} or later; date the entry, or set the status "not-stated"`,
      );
  }
}
