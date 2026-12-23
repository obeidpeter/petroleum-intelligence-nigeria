// Renders parts of the client to HTML text. rendering.test.ts bundles this file before using it,
// because Node cannot read TSX.
import { renderToString } from 'preact-render-to-string';
import type { Answer, Boundaries, Dataset } from '../../../src/shared/types.ts';
import { homePage, pages } from '../../../src/web/app/pages.ts';
import { NigeriaMap } from '../../../src/web/components/map/nigeria-map.tsx';
import { AnswerView } from '../../../src/web/pages/assistant/answer-view.tsx';
import features from '../../../src/web/pages/index.gen.ts';

export { features, homePage, pages };

export function renderPage(id: string, dataset: Dataset, detail?: string): string {
  const page = pages.find((item) => item.id === id);
  if (!page) throw new Error(`There is no page ${id}`);
  return renderToString(<page.component dataset={dataset} detail={detail} />);
}

export const renderAnswer = (dataset: Dataset, answer: Answer): string =>
  renderToString(<AnswerView dataset={dataset} answer={answer} />);

export const renderMap = ({ gis }: Dataset, boundaries: Boundaries): string =>
  renderToString(
    <NigeriaMap
      boundaries={boundaries}
      gis={gis}
      assets={gis.assets}
      selected={gis.assets[0]}
      onSelect={() => {}}
    />,
  );
