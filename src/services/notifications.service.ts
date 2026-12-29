import { api } from './api';

/** In-app notifications feed, same routes as the web PWA. */

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  link: string | null;
  /** Where it leads, for order notifications. Read it with notificationTarget. */
  data?: unknown;
  created_at: string;
}

export interface NotificationFeed {
  notifications: AppNotification[];
  total: number;
  unread: number;
}

/** Newest first. */
export function getNotifications(page = 1, pageSize = 30): Promise<NotificationFeed> {
  return api(`/api/notifications?page=${page}&pageSize=${pageSize}`);
}

export async function markNotificationRead(id: string): Promise<void> {
  await api(`/api/notifications/${id}/read`, { method: 'PATCH' });
}

export async function markAllNotificationsRead(): Promise<void> {
  await api('/api/notifications/read-all', { method: 'PATCH' });
}
