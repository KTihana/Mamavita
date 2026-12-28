export interface RemoteVersionInfo {
  version: string;
  releaseDate?: string;
  notes?: string[];
  apkUrl?: string;
}

export const CURRENT_VERSION: string = __APP_VERSION__;
export const GITHUB_REPO = 'KTihana/Mamavita';
export const LATEST_APK_URL = `https://github.com/${GITHUB_REPO}/releases/latest/download/Mamavita.apk`;
const RAW_VERSION_URL = `https://raw.githubusercontent.com/${GITHUB_REPO}/main/public/version.json`;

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
 * Checks GitHub Releases (to confirm the APK is actually built & published),
 * and falls back to raw.githubusercontent.com/main/public/version.json (no 60/hr API rate limit)
 * so in-app update checks never silently fall back to the local bundled version.json.
 */
export async function fetchRemoteVersion(): Promise<RemoteVersionInfo | null> {
  // 1. Primary: GitHub Releases API (ensures the APK asset is already published)
  try {
    const gh = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (gh.ok) {
      const rel = await gh.json();
      const tag = String(rel.tag_name || '').replace(/^v/i, '');
      if (tag) {
        const assets = (rel.assets || []) as { name?: string; browser_download_url?: string }[];
        // Prefer versioned APK name (e.g. Mamavita-v1.8.0.apk) so Android Downloads never confuses old APKs
        const versionedApk = assets.find((a) => String(a.name || '').includes(`v${tag}`) && String(a.name || '').endsWith('.apk'));
        const anyApk = assets.find((a) => String(a.name || '').endsWith('.apk'));
        const notes = String(rel.body || '')
          .split('\n')
          .map((l: string) => l.replace(/^[-*•]\s*/, '').trim())
          .filter(Boolean)
          .slice(0, 6);
        return {
          version: tag,
          releaseDate: rel.published_at ? String(rel.published_at).slice(0, 10) : undefined,
          notes,
          apkUrl: versionedApk?.browser_download_url || anyApk?.browser_download_url || LATEST_APK_URL,
        };
      }
    }
  } catch {
    // fall through to raw GitHub version.json
  }

  // 2. Rate-limit-free fallback: raw GitHub public/version.json
  try {
    const raw = await fetch(`${RAW_VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (raw.ok) {
      const json = (await raw.json()) as RemoteVersionInfo;
      if (json?.version) {
        const cleanVer = json.version.replace(/^v/i, '');
        return {
          ...json,
          version: cleanVer,
          apkUrl: `https://github.com/${GITHUB_REPO}/releases/download/v${cleanVer}/Mamavita-v${cleanVer}.apk`,
        };
      }
    }
  } catch {
    // fall through for local/web hosting only
  }

  // 3. Web-only fallback (never return bundled local version.json inside Android APK)
  if (!isCapacitorNative()) {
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

  return null;
}
