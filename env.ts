import * as v from 'valibot';

// Typed env (probed by @solidjs/vite-plugin). Server vars are read from process.env at boot.
export default {
  server: {
    // SQLite file built by `pnpm ingest` (data/items.db locally, /data/items.db in Docker)
    DB_PATH: v.optional(v.pipe(v.string(), v.minLength(1)), 'data/items.db'),
  },
  client: {
    VITE_APP_NAME: v.optional(v.pipe(v.string(), v.minLength(1)), 'WoW Forever Raid Items'),
  },
};
