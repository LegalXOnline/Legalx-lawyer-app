import { api } from './api';
import type { Offering, OfferingUpdate, SavedOffering } from './models';

/**
 * The document services a lawyer offers. The price is theirs; the minimum, the
 * fee and what they receive are the server's, and are only displayed here.
 */

/** Every catalogue service, whether or not the lawyer has set it up. */
export async function getOfferings(): Promise<Offering[]> {
  return (await api<{ offerings: Offering[] }>('/api/lawyers/me/document-offerings')).offerings;
}

/**
 * Creates or changes one offering. Fields left out keep their saved value, and
 * PUT sets absolute values, so sending it twice does no harm.
 */
export async function putOffering(slug: string, update: OfferingUpdate): Promise<SavedOffering> {
  const path = `/api/lawyers/me/document-offerings/${encodeURIComponent(slug)}`;
  return (await api<{ offering: SavedOffering }>(path, { method: 'PUT', body: update })).offering;
}

/** The server's current minimum price, for the form's hint. */
export async function getMinPricePaise(): Promise<number> {
  const { config } = await api<{ config: { document_min_price_paise: number } }>('/api/config', { auth: false });
  return config.document_min_price_paise;
}
