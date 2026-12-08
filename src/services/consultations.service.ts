import { api } from './api';

/**
 * Lawyer-side consultations, against the same endpoints the web PWA uses
 * (lib/api.ts: apiGetPortalConsultations / apiMarkConsultationComplete). The
 * live call/chat room is a follow-up phase and reuses android-ios's Agora
 * engine; this service covers the list and the complete action the tabs need.
 */

export type ConsultStatus = 'pending' | 'upcoming' | 'active' | 'completed' | 'cancelled';
export type ConsultType = 'chat' | 'voice' | 'video';

export interface PortalConsultation {
  id: string;
  type: ConsultType;
  status: ConsultStatus;
  scheduledAt: string | null;
  clientName: string;
  clientId: string;
  caseNote: string | null;
  postCallNote: string | null;
  durationMin: number | null;
  fee: number;
  agoraChannel: string | null;
}

export async function getPortalConsultations(status?: ConsultStatus): Promise<PortalConsultation[]> {
  const qs = status ? `?status=${status}` : '';
  try {
    return await api<PortalConsultation[]>(`/api/consultations/lawyer${qs}`);
  } catch {
    return [];
  }
}

export async function markConsultationComplete(id: string, postCallNote: string): Promise<void> {
  await api(`/api/consultations/${id}/complete`, {
    method: 'PATCH',
    body: { postCallNote },
  });
}
