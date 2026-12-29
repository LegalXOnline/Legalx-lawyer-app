/**
 * The backend's shapes for document orders and services, as sent (see
 * legalx-web-live/docs/W1A_API_MAP.md). Types only.
 */

export type OrderStatus =
  | 'new'
  | 'accepted'
  | 'in_progress'
  | 'awaiting_client'
  | 'delivered'
  | 'completed'
  | 'cancelled'
  | 'refunded';

export interface OrderSummary {
  id: string;
  orderNumber: string;
  serviceSlug: string;
  lawyerId: string | null;
  status: OrderStatus;
  pricePaise: number | null;
  priceRupees: number | null;
  payMethod: string;
  acceptDeadline: string | null;
  createdAt: string;
}

export interface OrderDetail extends OrderSummary {
  customerNotes: string | null;
  revisionCount: number;
  maxRevisions: number;
  rating: number | null;
  ratingComment: string | null;
  deliveredAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  /** The other party's full name; the lawyer's screens show the first name only. */
  counterpartyName: string | null;
}

export interface OrderTimelineEntry {
  status: string;
  note: string | null;
  createdAt: string;
}

export interface OrderWithTimeline {
  order: OrderDetail;
  timeline: OrderTimelineEntry[];
}

export interface Offering {
  slug: string;
  title: string;
  govtDutyNote: string | null;
  enabled: boolean;
  pricePaise: number | null;
  priceRupees: number | null;
  turnaroundDays: number | null;
  /** The server's own "You will receive …" sentence; shown, never computed. */
  takeHome: string | null;
  updatedAt: string | null;
}

/** What PUT returns: an offering without the catalogue's title and duty note. */
export type SavedOffering = Omit<Offering, 'title' | 'govtDutyNote'>;

export interface OfferingUpdate {
  enabled: boolean;
  pricePaise?: number;
  turnaroundDays?: number;
}
