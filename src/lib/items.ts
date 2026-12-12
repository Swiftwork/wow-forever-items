// Server functions: the UI calls these directly; in the browser they become typed fetches.
import { query } from '@solidjs/router';
import { getCatalog, getItemDetail } from '../server/catalog';

export const getItems = query(async () => {
  'use server';
  return getCatalog();
}, 'catalog');

export const getItem = query(async (id: number) => {
  'use server';
  if (!Number.isInteger(id) || id <= 0) return null;
  return getItemDetail(id);
}, 'item');
