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
  /** draft, revision_1, delivered… Null before it is accepted and once cancelled. */
  workStatus?: string | null;
  /** A revision waits for this lawyer: to deliver, or to decide on. */
  revisionPending?: boolean;
}

/** After commission and before TDS, worked out by the server. */
export interface OrderEarning {
  lines: { kind: 'document' | 'addon' | 'revision' | 'refund'; title: string; grossPaise: number; netPaise: number }[];
  grossPaise: number;
  netPaise: number;
  state: 'after_acceptance' | 'on_hold' | 'payable' | 'paid';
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
  /** When the client's silence becomes acceptance. */
  autoAcceptAt?: string | null;
  earning?: OrderEarning | null;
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

// ─── Order room (legalX-backend/docs/API_ORDER_ROOM.md) ──────────────────────

export interface OpenOffer {
  id: string;
  serviceSlug: string;
  serviceTitle: string;
  /** What the client paid. Not what this lawyer will be paid. */
  amountPaise: number;
  expiresAt: string;
}

/** Open to this lawyer only if the client first pays the difference. */
export interface AboveBudgetOffer extends OpenOffer {
  yourPricePaise: number;
  extraPaise: number;
  /** Set once this lawyer has asked and is waiting for the client. */
  requestId: string | null;
}

export interface AvailableWork {
  offers: OpenOffer[];
  aboveBudget: AboveBudgetOffer[];
}

export interface DeclineResult {
  ok: boolean;
  /** Offered to other lawyers, or cancelled and refunded. */
  outcome: 'offered' | 'cancelled';
  duplicate: boolean;
}

export interface Deliverable {
  id: string;
  version: number;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string | null;
  createdAt: string;
}

export interface Revision {
  id: string;
  /** `extra_requested`: past the free ones, waiting for a choice or for the client's yes. */
  status: 'open' | 'extra_requested' | 'replied' | 'in_review' | 'resolved';
  orderedByAdmin: boolean;
  note: string | null;
  reply: string | null;
  documentCorrect: boolean | null;
  repliedAt: string | null;
  reviewNote: string | null;
  reviewRequestedAt: string | null;
  /** How one past the free revisions was taken on. */
  agreedAs: 'free' | 'paid' | null;
  outcome: 'redelivered' | 'superseded' | 'approved' | 'free_revision' | 'refund' | 'closed' | 'refused' | null;
  decisionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface CallInfo {
  id: string;
  status: 'ringing' | 'active';
  startedByMe: boolean;
  startedAt: string | null;
  expiresAt: string | null;
}

export interface CallState {
  /** Free seconds left on the order, for all its calls together. */
  remainingSeconds: number;
  call: CallInfo | null;
}

/** What POST call/token answers: enough to join the channel, or to stay in it. */
export interface CallToken {
  callId: string;
  channel: string;
  agoraAppId: string;
  uid: number;
  token: string;
  tokenExpiresInSeconds: number;
  status: 'ringing' | 'active';
  startedAt: string | null;
  expiresAt: string | null;
  remainingSeconds: number;
}

/** What the server says this lawyer may do now. Never worked out in the app. */
export interface RoomActions {
  deliver: boolean;
  quoteAddon: boolean;
  replyToRevision: boolean;
  reviseFree: boolean;
  quoteRevision: boolean;
  refuseRevision: boolean;
  reportProblem: boolean;
  editFilingDetails: boolean;
}

/** One of the two boxes for paid extra work. */
export interface AddonSlot {
  slot: number;
  maxPaise: number;
  /** `locked` until the one before it is used. */
  state: 'open' | 'locked' | 'used';
  addonId: string | null;
}

/** A revision asked for after the free ones were used. */
export interface FurtherRevision {
  id: string;
  note: string | null;
  maxPaise: number;
  quote: Addon | null;
}

export interface Room {
  orderId: string;
  orderStatus: OrderStatus;
  role: 'client' | 'lawyer';
  readOnly: boolean;
  awaitingLawyer: boolean;
  underReview: boolean;
  chat: { lastReadSeq: number; otherLastReadSeq: number; unread: number };
  call: CallState & { available: boolean };
  openAddons: number;
  addonSlots: AddonSlot[];
  revisionsUsed: number;
  maxRevisions: number;
  freeRevisionsLeft: number;
  furtherRevision: FurtherRevision | null;
  revisions: Revision[];
  actions: RoomActions;
}

export interface RoomMessage {
  id: string;
  /** Rises, but not one by one: a gap is not a lost message. */
  seq: number;
  mine: boolean;
  senderRole: string;
  body: string | null;
  maskCategories: string[];
  /** The url is short-lived: fetch the message again to open the file. */
  attachment: { name: string; mime: string; url: string | null } | null;
  createdAt: string;
}

export interface MessagePage {
  messages: RoomMessage[];
  hasMore: boolean;
  lastReadSeq: number;
  otherLastReadSeq: number;
  unread: number;
  readOnly: boolean;
}

export interface SentMessage {
  message: RoomMessage;
  /** Shown to the sender when contact details were hidden. */
  warning: string | null;
  flagged: boolean;
}

export interface ClientFile {
  messageId: string;
  seq: number;
  name: string;
  mime: string;
  url: string | null;
  createdAt: string;
}

export interface Addon {
  id: string;
  kind: 'addon' | 'revision';
  title: string | null;
  turnaroundDays: number | null;
  amountPaise: number;
  note: string | null;
  declineReason: string | null;
  status: 'quoted' | 'paid' | 'declined' | 'cancelled';
  payMethod: string | null;
  returnedPaise: number | null;
  refundedAt: string | null;
  refundMethod: string | null;
  createdAt: string;
  paidAt: string | null;
  closedAt: string | null;
}

export type FilingValue = string | number | boolean | null;

export interface FilingDetails {
  filingDetails: Record<string, FilingValue> | null;
  updatedAt: string | null;
}
