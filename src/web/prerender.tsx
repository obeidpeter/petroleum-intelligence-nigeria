// Runs at build time, in Node. Without this the page would stay empty until the script has loaded.
import { renderToString } from 'preact-render-to-string';
import { App } from './app/app.tsx';

/** The page as it is before the data has loaded. */
export default (): string => renderToString(<App />);
