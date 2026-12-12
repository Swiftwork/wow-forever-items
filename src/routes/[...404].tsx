import { Title } from '@solidjs/meta';
import type { RouteDefinition } from '@solidjs/router';
import { httpStatus } from '@solidjs/web';

// Catch-all: httpStatus() sets the SSR response status before the head flushes.
export const route = {
  preload: () => httpStatus(404),
} satisfies RouteDefinition;

export default function NotFound() {
  return (
    <main class="error-state">
      <Title>Not Found - WoW Forever Raid Items</Title>
      <h1>Page not found</h1>
      <p>
        <a href="/">Back to the raid item list</a>
      </p>
    </main>
  );
}
