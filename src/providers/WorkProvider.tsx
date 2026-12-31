import * as Notifications from 'expo-notifications';
import { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';

import { eventOf, orderIdOf } from '@features/notifications/target';
import { createChatStore } from '@features/room/chatStore';
import type { ChatStore } from '@features/room/chatStore';
import type { AvailableWork, Offering, OrderSummary } from '@services/models';
import { getNotifications, markNotificationRead } from '@services/notifications.service';
import type { NotificationFeed } from '@services/notifications.service';
import { getOfferings } from '@services/offerings.service';
import { getMessages, markRead, sendMessage, uploadAttachment } from '@services/orderRoom.service';
import { getOpenOffers, getOrders } from '@services/orders.service';
import { createResource } from '@shared/resource';
import type { Resource } from '@shared/resource';
import { newId } from '@shared/uuid';
import { useAuth } from './AuthProvider';

/** Enough recent rows to find every open revision and unread message. */
const FEED_SIZE = 100;
/** A burst of pushes becomes one read, well inside the API-wide rate limit. */
const PUSH_SETTLE_MS = 3_000;

/**
 * The lawyer's orders, offers, services and notifications, held once so the
 * lists, the order screens and the tab badge cannot disagree. Chats live here
 * too, so a message being sent survives leaving its screen.
 */
interface Work {
  orders: Resource<OrderSummary[]>;
  offers: Resource<AvailableWork>;
  offerings: Resource<Offering[]>;
  feed: Resource<NotificationFeed>;
  chatFor: (orderId: string) => ChatStore;
}

interface WorkState extends Work {
  /** Marks an order's unread notifications of one event as read. */
  markSeen: (orderId: string, event: string) => void;
}

const Ctx = createContext<WorkState | null>(null);

function createWork(): Work {
  const chats = new Map<string, ChatStore>();
  return {
    orders: createResource(getOrders),
    offers: createResource(getOpenOffers),
    offerings: createResource(getOfferings),
    feed: createResource(() => getNotifications(1, FEED_SIZE)),
    chatFor: (orderId) => {
      let chat = chats.get(orderId);
      if (!chat) {
        chat = createChatStore({
          page: (cursor) => getMessages(orderId, cursor),
          send: (m) => sendMessage(orderId, m),
          upload: (file, onProgress) => uploadAttachment(orderId, file, onProgress),
          read: (seq) => markRead(orderId, seq),
          newId,
        });
        chats.set(orderId, chat);
      }
      return chat;
    },
  };
}

export function WorkProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const lawyerId = user?.role === 'lawyer' ? user.id : null;

  // New stores for each account: nothing of one lawyer's survives into the next.
  const work = useMemo(() => ({ owner: lawyerId, ...createWork() }), [lawyerId]);

  useEffect(() => {
    if (!work.owner) return;
    void work.offerings.load();
    const reload = () => {
      void work.orders.load();
      void work.offers.load();
      void work.feed.load();
    };
    reload();

    // News arrives as a push, or while the app was in the background.
    const state = AppState.addEventListener('change', (next) => {
      if (next === 'active') reload();
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    let onlyMessages = true;
    const push = Notifications.addNotificationReceivedListener((n) => {
      if (eventOf(n.request.content.data) !== 'chat_message') onlyMessages = false;
      timer ??= setTimeout(() => {
        if (onlyMessages) void work.feed.load();
        else reload();
        timer = undefined;
        onlyMessages = true;
      }, PUSH_SETTLE_MS);
    });
    return () => {
      state.remove();
      push.remove();
      clearTimeout(timer);
    };
  }, [work]);

  const markSeen = useCallback(
    (orderId: string, event: string) => {
      const rows = work.feed.getSnapshot().data?.notifications ?? [];
      const ids = rows.filter((n) => !n.is_read && orderIdOf(n.data) === orderId && eventOf(n.data) === event).map((n) => n.id);
      if (ids.length === 0) return;
      work.feed.mutate((feed) => markRowsRead(feed, ids));
      // A row that stays unread only shows its alert again after the next read.
      for (const id of ids) markNotificationRead(id).catch(() => {});
    },
    [work],
  );

  const value = useMemo(() => ({ ...work, markSeen }), [work, markSeen]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function markRowsRead(feed: NotificationFeed, ids: readonly string[]): NotificationFeed {
  const changed = feed.notifications.filter((n) => !n.is_read && ids.includes(n.id)).length;
  return {
    ...feed,
    unread: Math.max(0, feed.unread - changed),
    notifications: feed.notifications.map((n) => (ids.includes(n.id) ? { ...n, is_read: true } : n)),
  };
}

export function useWork(): WorkState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useWork must be used inside WorkProvider');
  return ctx;
}
