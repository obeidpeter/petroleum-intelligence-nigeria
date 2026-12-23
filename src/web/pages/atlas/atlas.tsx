import type { PageProps } from '../../app/page.ts';
import { ExternalLink } from '../../components/external-link/external-link.tsx';
import { MapLegend } from '../../components/map/map-legend.tsx';
import { PageHeader } from '../../components/page-header/page-header.tsx';
import { useMemory } from '../../lib/memory.ts';
import { AssetDirectory } from './asset-directory.tsx';
import { AtlasMap } from './atlas-map.tsx';
import { atlasView, matchingAssets, openView } from './view.ts';
import './atlas.css';

export function Atlas({ dataset: { gis }, detail }: PageProps) {
  const [view, update] = useMemory(atlasView, (left) => openView(left, detail, gis.assets));
  const assets = matchingAssets(gis.assets, view);
  const selected = assets.find((asset) => asset.id === view.asset);

  const toggleLayer = (id: string, shown: boolean) => {
    const layers = new Set(view.layers);
    if (shown) layers.add(id);
    else layers.delete(id);
    update({ layers });
  };

  return (
    <>
      <PageHeader
        label="GIS & asset directory"
        title="Infrastructure atlas"
        summary="Browse selected public records across upstream, midstream and downstream. The list remains usable when the map is turned off."
      />
      <div class="atlas-grid">
        <section class="card pad">
          <div class="card-head">
            <div>
              <h2>National asset map</h2>
              <p>36 states and the Federal Capital Territory</p>
            </div>
            <button
              class="button"
              type="button"
              aria-pressed={view.listOnly}
              onClick={() => update({ listOnly: !view.listOnly })}
            >
              {view.listOnly ? 'Show map' : 'List only'}
            </button>
          </div>
          <fieldset class="layers">
            <legend>Map and list layers</legend>
            {gis.layers.map((layer) => (
              <label key={layer.id}>
                <input
                  type="checkbox"
                  checked={view.layers.has(layer.id)}
                  onChange={(event) => toggleLayer(layer.id, event.currentTarget.checked)}
                />{' '}
                {layer.label}
              </label>
            ))}
          </fieldset>
          {view.listOnly ? (
            <p class="caption">Map hidden. Search and select assets in the directory.</p>
          ) : (
            <AtlasMap gis={gis} assets={assets} selected={selected} view={view} update={update} />
          )}
          <MapLegend layers={gis.layers} />
          <p class="caption">
            {gis.boundary.credit}{' '}
            <ExternalLink href={gis.boundary.licenseUrl}>{gis.boundary.license}</ExternalLink>
          </p>
        </section>
        <AssetDirectory
          total={gis.assets.length}
          assets={assets}
          selected={selected}
          view={view}
          update={update}
        />
      </div>
    </>
  );
}
