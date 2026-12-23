// The shared styles come first, so that the components and pages can override them.
import './styles/tokens.css';
import './styles/base.css';
import './styles/cards.css';
import './styles/controls.css';
import { hydrate } from 'preact';
import { App } from './app/app.tsx';

// The build has already put the frame of the page into index.html.
hydrate(<App />, document.querySelector('#app') as HTMLElement);
