export type Target = {
  tabId: number;
  documentId: string;
  origin: string;
  createdAt: number;
  expiresAt: number;
};

export const offerLife = 120_000;
/** The side panel stays in view beside the form, so its review may last longer. */
export const panelLife = 600_000;
export const tokenPattern = /^[a-f0-9]{32}$/;

export function secureOrigin(url?: string) {
  if (!url) return;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password &&
        parsed.origin.length <= 512) return parsed.origin;
  } catch { return; }
}

export function validTarget(value: unknown, now: number): value is Target {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 5) return false;
  const t = value as Target;
  return Number.isSafeInteger(t.tabId) && t.tabId >= 0 &&
    typeof t.documentId === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(t.documentId) &&
    typeof t.origin === 'string' && secureOrigin(t.origin) === t.origin &&
    Number.isSafeInteger(t.createdAt) && t.createdAt <= now &&
    [offerLife, panelLife].includes(t.expiresAt - t.createdAt) && now < t.expiresAt;
}
