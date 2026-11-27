export const API_URL = 'https://api.kathalok.in';
export const STATUS_API = 'https://api.kathalok.in/api/v1/subscriptions/order-status';
export const POLL_INTERVAL_MS = 3000;
export const POLL_TIMEOUT_MS = 60000;

export type UpiApp = 'GPAY' | 'PHONEPE' | 'PAYTM' | 'BHIM' | 'AMAZONPAY' | 'DEFAULT';
export type Phase = 'idle' | 'redirecting' | 'polling' | 'success' | 'timeout' | 'error';

export function setSubscriberCookie(mobileNum: string): void {
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toUTCString();
  document.cookie = `subscriber_mobile=${encodeURIComponent(mobileNum)}; expires=${expires}; path=/; domain=.kathalok.in; SameSite=Lax`;
}

export function buildRedirectUrl(
  baseUrl?: string | null,
  orderId?: string | null,
  clickId?: string | null
): string {
  const fallback = 'https://kathalok.in/';
  const raw = baseUrl && typeof baseUrl === 'string' && baseUrl.trim() ? baseUrl.trim() : fallback;
  try {
    const u = new URL(raw);
    if (orderId) {
      u.searchParams.set('login_success', '1');
      u.searchParams.set('order_id', orderId);
    }
    if (clickId) {
      u.searchParams.set('click_id', clickId);
    }
    return u.toString();
  } catch {
    const clean = raw.replace(/\/+$/, '');
    if (!orderId) return `${clean}/`;
    return (
      `${clean}/?login_success=1&order_id=${encodeURIComponent(orderId)}` +
      (clickId ? `&click_id=${encodeURIComponent(clickId)}` : '')
    );
  }
}

export async function parseJsonResponse(res: Response): Promise<{ ok: boolean; data: any }> {
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    const data = await res.json();
    return { ok: res.ok, data };
  }
  const text = await res.text();
  let data: any = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { ok: res.ok, data };
}

export function extractOrderId(d: any): string | undefined {
  return (
    d?.order_id ||
    d?.cf_subscription_id ||
    d?.subscription_id ||
    d?.data?.order_id ||
    d?.data?.cf_subscription_id ||
    d?.data?.subscription_id
  );
}

export function extractUpiIntentData(ud: any): any {
  return (
    ud?.cashfree?.data?.payload?.upiIntentData ||
    ud?.data?.cashfree?.data?.payload?.upiIntentData ||
    ud?.upiIntentData
  );
}

export function resolveUpiDeepLink(upiData: any, selectedApp: UpiApp): string | undefined {
  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
  const linkMap: Record<string, string> = isIos
    ? upiData?.iosAuthAppLinks || {}
    : upiData?.androidAuthAppLinks || {};
  return linkMap[selectedApp] || linkMap['DEFAULT'];
}
