import type { Asset, Gis } from '../../../shared/types.ts';
import { ExternalLink } from '../../components/external-link/external-link.tsx';
import { layerColour } from '../../components/map/layers.ts';
import { Swatch } from '../../components/map/swatch.tsx';
import { allSectors, type AtlasView } from './view.ts';
import './asset-directory.css';

const sectors = [allSectors, 'Upstream', 'Midstream', 'Downstream', 'Power'];

interface AssetDirectoryProps {
  gis: Gis;
  /** The assets that pass the filters. */
  assets: readonly Asset[];
  selected: Asset | undefined;
  view: AtlasView;
  update: (changes: Partial<AtlasView>) => void;
}

/** The searchable list of assets, with the profile of the selected one. */
export function AssetDirectory({ gis, assets, selected, view, update }: AssetDirectoryProps) {
  return (
    <section class="card pad" aria-labelledby="list-title">
      <h2 id="list-title">Asset directory</h2>
      <div class="field">
        <label for="asset-search">Find by asset, state or area</label>
        <input
          class="atlas-search"
          id="asset-search"
          type="search"
          value={view.query}
          autocomplete="off"
          placeholder="e.g. ANOH or Rivers"
          onInput={(event) => update({ query: event.currentTarget.value })}
        />
      </div>
      <div class="field">
        <label for="asset-sector">Sector</label>
        <select
          id="asset-sector"
          value={view.sector}
          onChange={(event) => update({ sector: event.currentTarget.value })}
        >
          {sectors.map((sector) => (
            <option key={sector}>{sector}</option>
          ))}
        </select>
      </div>
      <p class="caption" role="status">
        {assets.length} of {gis.assets.length} public records
      </p>
      <div class="asset-list">
        {assets.map((asset) => (
          <button
            key={asset.id}
            type="button"
            class="asset-button"
            aria-pressed={asset === selected}
            onClick={(event) => {
              update({ asset: asset.id });
              // Safari does not focus a button when it is clicked.
              event.currentTarget.focus();
            }}
          >
            <Swatch colour={layerColour(gis, asset.layer)} />
            <span>
              <strong>{asset.name}</strong>
              <small>
                {asset.geography} · {asset.precision}
              </small>
            </span>
          </button>
        ))}
        {!assets.length && (
          <p class="empty">No assets match. Change the search or enable more layers.</p>
        )}
      </div>
      {selected ? (
        <AssetProfile asset={selected} />
      ) : (
        <p class="caption">
          Select a map marker or list entry for the asset’s source and location precision.
        </p>
      )}
    </section>
  );
}

const AssetProfile = ({ asset }: { asset: Asset }) => (
  <article class="asset-profile" aria-label="Selected asset profile">
    <h3>{asset.name}</h3>
    <span class="tag confirmed">Reported location</span>{' '}
    <span class="tag approximate">{asset.precision}</span>
    <p>
      {asset.sector} · {asset.geography}
    </p>
    <p>{asset.description}</p>
    <p class="small">The source names the general location. The map geometry is generalised.</p>
    <p>
      <ExternalLink href={asset.url}>
        {asset.sourceName} · {asset.sourcePeriod}
      </ExternalLink>
    </p>
    {asset.sourceLinks?.map((source) => (
      <p key={source.url}>
        <ExternalLink href={source.url}>
          {source.sourceName} · {source.supports}
        </ExternalLink>
      </p>
    ))}
  </article>
);
