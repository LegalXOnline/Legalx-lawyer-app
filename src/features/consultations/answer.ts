import type { ConsultType } from '@services/consultations.service';

/**
 * Which consultation the lawyer has just agreed to join. Kept here and not in
 * the route, so no link or notification can open the room by itself and turn on
 * the microphone or camera.
 */
let agreed: { id: string; type: ConsultType } | null = null;

export function agreeToJoin(id: string, type: ConsultType): void {
  agreed = { id, type };
}

export function joinAgreed(id: string): ConsultType | null {
  return agreed?.id === id ? agreed.type : null;
}

export function forgetAgreement(): void {
  agreed = null;
}

let chatRunning = false;
/** A chat consultation is open, and its client's time is running. */
export function setChatRunning(running: boolean): void {
  chatRunning = running;
}
export const isChatRunning = () => chatRunning;
