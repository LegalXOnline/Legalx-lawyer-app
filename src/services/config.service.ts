import type { VersionInfo } from '@providers/appVersion';

import { api } from './api';

/** The oldest build the server still works with. Asked before sign-in. */
export function getAppVersion(): Promise<VersionInfo> {
  return api<VersionInfo>('/api/app/version?app=lawyer', { auth: false });
}
