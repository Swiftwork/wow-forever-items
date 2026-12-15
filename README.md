# WoW Forever Raid Items

A browser for every raid item in WoW Forever (Hyjal Summit, Barrow Deeps, Onyxia's Lair). It includes items that exist in
the client but whose stats are still hidden, and a revision history that shows how each item changed between client
builds and hotfix pushes.

Built with Solid 2.0 (SSR + server functions) on a read-only SQLite file.

## How the data is built

The game client is the source of truth. Websites only add drop locations and confirm what has been seen.

| Step | Command | What it does |
| --- | --- | --- |
| Datamine | `pnpm datamine` | Pulls the item, spell and budget tables for all 38 Forever builds from wago.tools, plus Classic Era 1.15.9 as the baseline. Snapshots and decodes the local hotfix cache (`_forever_/Cache/ADB/enUS/DBCache.bin`). |
| Scrape | `pnpm scrape` | Fetches item lists from Method, Warcraftmaps, Timesaver, RankedBoost and CoachCarry (cached in `data/web`). |
| History | `pnpm history` | Fetches every ItemSparse/Item hotfix push for each item from wago.tools (incremental, cached in `data/wago-hotfixes`). This step is slow the first time. |
| Build | `pnpm ingest` | Normalises stats, works out sources by consensus, builds revisions, and writes `data/items.db`. Use `pnpm ingest:offline` to skip the Wowhead tooltip refresh. |

Run `pnpm update-db` to do all four and sync to the server (see below). Set `WOW_DIR` if WoW is not installed in `C:\Program Files (x86)\World of Warcraft`.

Raid item stats are not in the shipped client data; they arrive only as hotfixes. Stats are computed the way the
retail client computes them: stat allocation × the `RandPropPoints` budget, armor from `ItemArmorTotal` ×
`ArmorLocation` × `ItemArmorQuality`, and weapon damage from `ItemDamage*`. The tests in `ingest/stats.test.ts` check
this against known tooltips.

**What goes into the item list:**

- Boss drops, trash drops and tier tokens listed by any source.
- Raid quest rewards: Head of Onyxia and Mature Black Dragon Sinew.
- Unsourced epics: Forever tier set pieces (ilvl 65+, BoP) that are in the client but on no website yet.

**Revisions** are recorded each time the normalised item changes, in this order:

1. The Classic Era original.
2. Each client build.
3. Each wago.tools hotfix push.
4. Each local hotfix cache snapshot.

Every `pnpm datamine` keeps a fresh DBCache snapshot, so hotfixes you pick up by logging in become new revisions.

## The app

- **Filters:** raid, boss, source type, slot, armor type, weapon type, item type, quality, item level range, usable by
  class, effects (use, proc, equip, set, unique), bonus vs creature type, data status, new vs Classic, and revised.
- **Has stat:** pick any stat and combine with AND or OR. Each picked stat can take a minimum value.
- **Grouping:** up to two levels, e.g. raid → boss or slot → armor type.
- **Sorting:** item level, name, slot, DPS, armor, revision count, last changed, or any single stat.
- **Views:** a table or tooltip cards. Hover any item for its tooltip.
- **Shareable links:** all state lives in the URL, so any view can be bookmarked or shared.
- **Item page:** the tooltip, set bonuses, the revision timeline with before → after values, each source's claim, and
  where the sources disagree.

```powershell
pnpm install
pnpm dev        # http://localhost:3000
pnpm test
```

## Deploying on Unraid

The image contains only the web app. Build `items.db` on Windows and copy it to the share. The app reopens the database
when the file changes, so there is no need to restart the container.

Map the appdata share as a network drive and add it to `.env`:

```ini
SYNC_DIR=Z:\
# SYNC_BACKUP_DAYS=7   days of previous databases kept in Z:\backups (0 = keep all)
```

Log in to WoW Forever once so the client downloads the latest hotfixes. Then run:

```powershell
pnpm update-db
```

This runs every step in order: datamine, scrape, hotfix history, build, sync. If any step fails, it stops there and the
server's database is not touched. The sync step:

1. Checks the new database. If its data is the same as the server's, it stops: nothing is copied and no backup is made.
2. Copies it to `items.db.new` on the share and verifies the copy.
3. Copies the current `items.db` into `backups/`, named by when it was built. Backups older than 7 days are deleted,
   but the newest 3 are always kept.
4. Renames the new file into place. The container picks it up on the next page load.

| Option | Effect |
| --- | --- |
| `--local` | No network: snapshot the game client's hotfix cache and rebuild from cached web and wago data (what the daily task runs, about 30 seconds). After a client patch, new hotfixes wait until a full update has fetched the new build. If the update runs before you have logged in to the patched game, it stays on the previous build |
| `--skip-history` | Skip the wago.tools history step (about 15 minutes once the cache is filled) |
| `--skip-scrape` | Reuse the saved loot lists (they are refreshed at most every 12 hours anyway) |
| `--no-sync` | Build `data/items.db` only |
| `--force-sync` | Copy even if the share already has the same database, or if more than 5% of the items would lose their stats (normally refused) |

`pnpm sync` pushes the current `data/items.db` without rebuilding. To roll back, copy a file from `backups/` over
`items.db`.

### Daily scheduled task

```powershell
pnpm task:register -SyncDir \\tower\appdata\wow-forever-items -Time 06:00
```

This saves `SYNC_DIR` and `SYNC_BACKUP_DAYS` to `.env` and creates a Windows task that runs `pnpm update-db --local` every
day at the given time: it reads your client's hotfix cache, rebuilds and syncs, without calling wago.tools or any web
source. Add `-Full` to make the daily run a full update instead. If you give a mapped drive letter, it uses the drive's `\\server\share` path instead. The task:

- Runs as you, only while you are logged in, so it can reach the share without storing your password.
- Runs at the next chance if the PC was off at that time.
- Writes a log per run to `data\logs` (`last-update.log` is the newest) and keeps 30 days of logs.
- Shows success or failure under "Last Run Result" in Task Scheduler.

Add `-RunNow` to start a run straight away. `pnpm task:remove` deletes the task.

Hotfixes only reach the client's cache after you log in to the game, so the daily run picks up whatever the client has
seen since. After a client patch (the log warns when the client build is newer than the cached tables), or to refresh
loot sources and the wago.tools history, run a full `pnpm update-db` by hand.

### The container

CI builds the image on every push to `main`, pushes it to `registry.trutoo.com/wow-forever-raid-items` (tags
`latest` and the commit SHA) and asks Watchtower to update the running container. Data updates do not need a new
image: `pnpm update-db` replaces `items.db` on the share and the app reopens it.

On the Unraid box, the stack folder needs only `docker-compose.yml` and a `.env` with:

```ini
DATA_DIR=/mnt/user/appdata/wow-forever-items
```

Then run `docker compose up -d`. The container joins the external `proxy` network, publishes no port (the
reverse proxy reaches it at `http://wow_forever_items_app:3000`), mounts `DATA_DIR` read-only at `/data` and has the
Watchtower label.

Locally, `docker compose up --build` also loads `docker-compose.override.yml`: it builds the image from this folder,
skips the `proxy` network, publishes port 3000 and serves `./data/items.db`.

#### CI

`.github/workflows/ci.yml` runs lint, typecheck, tests and build on every pull request and push to `main`. The
data-backed tests skip themselves there, since `data/` only exists on the Windows box. The release job needs these
repository secrets:

| Secret | |
| --- | --- |
| `REGISTRY_USERNAME` / `REGISTRY_PASSWORD` | Login for `registry.trutoo.com` |
| `WATCHTOWER_API_TOKEN` | Token for the Watchtower HTTP API at `watchtower.trutoo.com` |

| Env | Default | |
| --- | --- | --- |
| `DB_PATH` | `data/items.db` (`/data/items.db` in Docker) | SQLite file built by `pnpm ingest` |
| `PORT` / `HOST` | `3000` / `0.0.0.0` in Docker | Node server |
| `WOW_DIR` | `C:\Program Files (x86)\World of Warcraft` | Used by `pnpm datamine` only |
