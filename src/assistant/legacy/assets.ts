import { line, response, type LegacyIntent } from './question.ts';

const layerIn = (q: string) => {
  if (/processing plant|gas plant/.test(q)) return 'processing';
  if (/refiner/.test(q)) return 'refinery';
  if (/terminal/.test(q)) return 'terminal';
  if (/pipeline/.test(q)) return 'pipeline';
  if (/oil ?field/.test(q)) return 'field';
  return undefined;
};

export const assets: LegacyIntent = ({ data, q }) => {
  const named = data.gis.assets.filter((asset) => q.includes(asset.name.toLowerCase()));
  if (
    !named.length &&
    !(
      /^(where|which|show|find|list)|asset|infrastructure|plant|refiner|terminal|pipeline/.test(
        q,
      ) &&
      /processing plant|gas plant|infrastructure|refiner|terminal|pipeline|oil field|oilfield/.test(
        q,
      )
    )
  )
    return;
  const layer = layerIn(q);
  const found = named.length
    ? named
    : data.gis.assets.filter((asset) => !layer || asset.layer === layer);
  return response(
    'Public infrastructure records',
    [
      line(
        'Reported locations',
        found.map((asset) => asset.name + ' — ' + asset.geography).join('; ') + '.',
      ),
      line(
        'Coverage',
        'The atlas is a selection of public records. It cannot establish national concentrations, current operations, or exact positions.',
      ),
    ],
    found.map((asset) => ({
      title: asset.sourceName + ' · ' + asset.name,
      url: asset.url,
      period: asset.sourcePeriod,
    })),
    { atlas: layer || 'all' },
  );
};
