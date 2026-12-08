import { api } from './api';

/** In-app notifications feed, same routes as the web PWA. */

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  link: string | null;
  created_at: string;
}

export async function getNotifications(
  params: { page?: number; pageSize?: number } = {},
): Promise<{ notifications: AppNotification[]; total: number; unread: number }> {
  const qs = new URLSearchParams(
    Object.entries(params).reduce<Record<string, string>>((acc, [k, v]) => {
      if (v !== undefined) acc[k] = String(v);
      return acc;
    }, {}),
  ).toString();
  try {
    return await api(`/api/notifications${qs ? `?${qs}` : ''}`);
  } catch {
    return { notifications: [], total: 0, unread: 0 };
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  await api(`/api/notifications/${id}/read`, { method: 'PATCH' });
}

export async function markAllNotificationsRead(): Promise<void> {
  await api('/api/notifications/read-all', { method: 'PATCH' });
}
