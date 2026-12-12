import { Title } from '@solidjs/meta';
import { Errored, Loading } from 'solid-js';
// Typed client env, validated and baked in at build time (see env.ts).
import { env } from 'virtual:solid-env/client';
import { Router } from './router';
import './App.css';

export default function App() {
  return (
    <Router>
      {(props) => (
        <>
          <Title>{env.VITE_APP_NAME}</Title>
          <Errored
            fallback={(err, reset) => (
              <main class="error-state">
                <h1>Couldn't load the item data</h1>
                <p class="dim">{String((err() as Error)?.message ?? err())}</p>
                <p class="dim">
                  Check that DB_PATH points at an items.db built with <code>pnpm ingest</code>.
                </p>
                <button type="button" onClick={reset}>
                  Retry
                </button>
              </main>
            )}
          >
            <Loading fallback={<main class="loading-state">Loading items…</main>}>{props.children}</Loading>
          </Errored>
        </>
      )}
    </Router>
  );
}
