import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DATA = process.env.WFRI_DATA ?? path.join(ROOT, 'data');
export const RAW = path.join(DATA, 'raw');
export const DBD_CACHE = path.join(DATA, 'dbd');
export const HOTFIX_DIR = path.join(DATA, 'hotfixes');
export const WEB_CACHE = path.join(DATA, 'web');
export const DB_FILE = process.env.DB_PATH ?? path.join(DATA, 'items.db');

export const WOW_DIR = process.env.WOW_DIR ?? 'C:/Program Files (x86)/World of Warcraft';
export const FOREVER_DIR = path.join(WOW_DIR, '_forever_');
export const DBCACHE_FILE = path.join(FOREVER_DIR, 'Cache', 'ADB', 'enUS', 'DBCache.bin');

export const FOREVER_PRODUCT = 'wowf';
export const CLASSIC_PRODUCT = 'wow_classic_era';
