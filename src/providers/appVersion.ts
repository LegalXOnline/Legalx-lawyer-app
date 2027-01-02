/** Whether this build is too old for the server. No imports, so it runs under node --test. */

export interface VersionInfo {
  minSupportedAndroid: string;
  minSupportedIOS: string;
  currentVersion: string;
  forceUpdate: boolean;
}

/** "1.10.0" is newer than "1.9.0". Null when either is not a plain version. */
export function isOlder(version: string, than: string): boolean | null {
  const parse = (v: string) => (/^\d+(\.\d+){0,2}$/.test(v) ? v.split('.').map(Number) : null);
  const a = parse(version);
  const b = parse(than);
  if (!a || !b) return null;
  for (let i = 0; i < 3; i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d < 0;
  }
  return false;
}

/** Only on a clear answer. A version that cannot be read must not lock anyone out. */
export function mustUpdate(info: VersionInfo, version: string | undefined, os: string): boolean {
  if (!info.forceUpdate || !version) return false;
  return isOlder(version, os === 'ios' ? info.minSupportedIOS : info.minSupportedAndroid) === true;
}
