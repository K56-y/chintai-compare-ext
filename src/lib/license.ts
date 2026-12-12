/**
 * License / Pro gating — a swappable seam for a future payment provider (e.g. ExtensionPay).
 *
 * Today: `DEV_FULL_ACCESS = true` gives everyone Pro, so nothing is limited.
 * To launch a free tier, set `DEV_FULL_ACCESS = false`; free users can then save up to
 * `FREE_TIER_ITEM_LIMIT` items. To integrate ExtensionPay later, implement `LicenseProvider`
 * (e.g. wrapping `extpay.getUser()` → `user.paid`) and call `setLicenseProvider()` at startup.
 */

/** Max saved saved listings for free users. */
export const FREE_TIER_ITEM_LIMIT = 20;

/** While true, everyone is treated as Pro (development / pre-monetization). */
export const DEV_FULL_ACCESS = true;

export type LicenseSource = 'dev' | 'free' | 'paid';

export interface LicenseStatus {
  isPro: boolean;
  source: LicenseSource;
}

export interface LicenseProvider {
  getStatus(): Promise<LicenseStatus>;
}

/** Default provider: full access in dev, otherwise free tier. */
export function createDefaultProvider(fullAccess: boolean = DEV_FULL_ACCESS): LicenseProvider {
  return {
    async getStatus() {
      return fullAccess ? { isPro: true, source: 'dev' } : { isPro: false, source: 'free' };
    },
  };
}

let provider: LicenseProvider = createDefaultProvider();

export function setLicenseProvider(p: LicenseProvider): void {
  provider = p;
}

export function resetLicenseProvider(): void {
  provider = createDefaultProvider();
}

export async function getLicenseStatus(): Promise<LicenseStatus> {
  try {
    return await provider.getStatus();
  } catch {
    // Never lock users out because a provider failed (e.g. offline).
    return { isPro: false, source: 'free' };
  }
}

export function itemLimit(status: LicenseStatus): number {
  return status.isPro ? Number.POSITIVE_INFINITY : FREE_TIER_ITEM_LIMIT;
}

export function canSaveMore(currentCount: number, status: LicenseStatus): boolean {
  return currentCount < itemLimit(status);
}
