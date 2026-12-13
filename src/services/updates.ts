export interface RemoteVersionInfo {
  version: string;
  releaseDate?: string;
  notes?: string[];
  apkUrl?: string;
}

export const CURRENT_VERSION: string = __APP_VERSION__;
export const GITHUB_REPO = 'KTihana/Mamavita';
export const LATEST_APK_URL = `https://github.com/${GITHUB_REPO}/releases/latest/download/Mamavita.apk`;

export function isCapacitorNative(): boolean {
  const w = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
  return Boolean(w.Capacitor?.isNativePlatform?.());
}

/** Returns positive if a > b, negative if a < b, 0 if equal. */
export function compareVersions(a: string, b: string): number {
  const clean = (s: string) => s.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pa = clean(a);
  const pb = clean(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * Checks GitHub Releases first (works inside the Android APK AND web app),
 * then falls back to /version.json for local/web hosting.
 */
export async function fetchRemoteVersion(): Promise<RemoteVersionInfo | null> {
  try {
    const gh = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (gh.ok) {
      const rel = await gh.json();
      const tag = String(rel.tag_name || '').replace(/^v/i, '');
      if (tag) {
        const apkAsset = (rel.assets || []).find((a: { name?: string }) =>
          String(a.name || '').endsWith('.apk')
        );
        const notes = String(rel.body || '')
          .split('\n')
          .map((l: string) => l.replace(/^[-*•]\s*/, '').trim())
          .filter(Boolean)
          .slice(0, 6);
        return {
          version: tag,
          releaseDate: rel.published_at ? String(rel.published_at).slice(0, 10) : undefined,
          notes,
          apkUrl: apkAsset?.browser_download_url || LATEST_APK_URL,
        };
      }
    }
  } catch {
    // fall through to /version.json
  }

  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const json = (await res.json()) as RemoteVersionInfo;
    if (!json?.version) return null;
    return { ...json, apkUrl: LATEST_APK_URL };
  } catch {
    return null;
  }
}
