// The shared styles come first, so that the components and pages can override them.
import './app/styles/tokens.css';
import './app/styles/base.css';
import './app/styles/cards.css';
import './app/styles/controls.css';
import { hydrate } from 'preact';
import { App } from './app/app.tsx';

// The build has already put the frame of the page into index.html.
hydrate(<App />, document.querySelector('#app') as HTMLElement);
