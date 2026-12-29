/**
 * Where a notification leads. One rule for the push tap, the banner and the
 * list, so they cannot disagree. Nothing in the payload is trusted beyond a
 * uuid and a known word: it ends up in a route.
 */
import { isUuid } from '../orders/orderLogic.ts';

const ORDER_SCREENS: Record<string, string> = {
  order: '',
  order_chat: '/chat',
  order_call: '/call',
  order_addons: '/addons',
  order_revision: '/revision',
};

function field(data: unknown, key: string): unknown {
  return typeof data === 'object' && data !== null ? (data as Record<string, unknown>)[key] : undefined;
}

export function eventOf(data: unknown): string | null {
  const event = field(data, 'event');
  return typeof event === 'string' ? event : null;
}

export function orderIdOf(data: unknown): string | null {
  const id = field(data, 'orderId');
  return isUuid(id) ? id : null;
}

const CONSULTATION = /^\/consultation\/([^/?#]+)/;

/** The consultation a push is about: a ring, or a message in its chat. */
export function consultationIdOf(data: unknown): string | null {
  const url = field(data, 'url');
  const id = typeof url === 'string' ? CONSULTATION.exec(url)?.[1] : null;
  return isUuid(id) ? id : null;
}

export function isConsultationCall(data: unknown): boolean {
  return field(data, 'kind') === 'call' && consultationIdOf(data) !== null;
}

/** `link` is the website path: on the row itself, or as `url` in a push. */
export function notificationTarget(data: unknown, link?: string | null): string | null {
  const screen = field(data, 'screen');
  if (screen === 'open_offers') return '/offers';

  const orderId = orderIdOf(data);
  if (orderId) {
    const suffix = typeof screen === 'string' && Object.hasOwn(ORDER_SCREENS, screen) ? ORDER_SCREENS[screen] : '';
    return `/orders/${orderId}${suffix}`;
  }

  // Rows from before `data` existed, and everything that is not an order.
  const url = field(data, 'url');
  const path = link ?? (typeof url === 'string' ? url : '');
  const consultation = CONSULTATION.exec(path)?.[1];
  // The room asks before it joins: a tap must not turn on the microphone.
  if (consultation) return isUuid(consultation) ? `/consultation/${consultation}` : '/consultations';
  const [, section, id] = /^\/lawyer-dashboard(?:\/([a-z-]+))?(?:\/([^/?#]+))?/.exec(path) ?? [];
  if (section === 'documents') return isUuid(id) ? `/orders/${id}` : '/documents';
  if (section === 'consultations') return '/consultations';
  if (section === 'payouts') return '/earnings';
  return null;
}
