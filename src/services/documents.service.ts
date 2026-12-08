import { api } from './api';

/**
 * Lawyer-side document work (drafting + verification), against the same routes
 * the web PWA uses (lib/api.ts: apiGetPortalDocuments / apiMarkDocumentComplete).
 *
 * Note: the web PWA's "upload deliverable" is a stub with no backend route yet
 * (PWA bug B1 — see docs/PWA_PARITY.md), so this service deliberately does NOT
 * expose a deliverable upload; the screen keeps that action disabled until a
 * real endpoint exists. Nothing here fakes a success.
 */

export type DocServiceType = 'drafting' | 'verification';
export type DocStatus = 'new' | 'in_progress' | 'delivered' | 'revision_requested' | 'completed';

export interface PortalDocument {
  id: string;
  serviceType: DocServiceType;
  documentType: string;
  status: DocStatus;
  clientName: string;
  revisionCount: number;
  pageCount: number | null;
  verificationTier: 'review_only' | 'review_and_consult' | null;
  fee: number;
  createdAt: string;
  deliverableUrl: string | null;
}

export async function getPortalDocuments(
  serviceType: DocServiceType,
  status?: DocStatus,
): Promise<PortalDocument[]> {
  const params = new URLSearchParams({ serviceType, ...(status ? { status } : {}) });
  try {
    return await api<PortalDocument[]>(`/api/applications/lawyer?${params.toString()}`);
  } catch {
    return [];
  }
}

export async function markDocumentComplete(id: string): Promise<void> {
  await api(`/api/applications/${id}/complete`, { method: 'PATCH' });
}
