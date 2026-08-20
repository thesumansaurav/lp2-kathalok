import { useState, useEffect, useRef } from 'react';
import { ShieldCheck, CheckCircle, Clock, Loader2 } from 'lucide-react';

const API_URL = 'https://api.kathalok.in';
const STATUS_API = 'https://api.kathalok.in/api/v1/subscriptions/order-status';
const POLL_INTERVAL_MS = 3000;
const POLL_TIMEOUT_MS = 60000; // 1 minute as requested

type UpiApp = 'GPAY' | 'PHONEPE' | 'PAYTM' | 'BHIM' | 'AMAZONPAY' | 'DEFAULT';
type Phase = 'idle' | 'redirecting' | 'polling' | 'success' | 'timeout' | 'error';

const UPI_APPS: { id: UpiApp; label: string; icon: string }[] = [
  {
    id: 'GPAY',
    label: 'GPay',
    icon: `<img src="/icons/gpay.svg" alt="GPay" style="width:100%;height:100%;object-fit:contain;background:#fff;padding:4px;border-radius:inherit;" />`,
  },
  {
    id: 'PHONEPE',
    label: 'PhonePe',
    icon: `<img src="/icons/phonepe.svg" alt="PhonePe" style="width:100%;height:100%;object-fit:contain;background:#fff;padding:4px;border-radius:inherit;" />`,
  },
  {
    id: 'PAYTM',
    label: 'Paytm',
    icon: `<img src="/icons/paytm.svg" alt="Paytm" style="width:100%;height:100%;object-fit:contain;background:#fff;padding:2px;border-radius:inherit;" />`,
  },
  {
    id: 'BHIM',
    label: 'BHIM',
    icon: `<img src="/icons/bhim.svg" alt="BHIM" style="width:100%;height:100%;object-fit:contain;background:#fff;padding:2px;border-radius:inherit;" />`,
  },
  {
    id: 'AMAZONPAY',
    label: 'Amazon Pay',
    icon: `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;background:#232f3e;border-radius:inherit;"><text x="50%" y="43%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-size="8" font-weight="700" font-family="Arial">amazon</text><text x="50%" y="67%" dominant-baseline="middle" text-anchor="middle" fill="#ff9900" font-size="8" font-weight="700" font-family="Arial">pay</text></svg>`,
  },
  {
    id: 'DEFAULT',
    label: 'Other UPI',
    icon: `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;background:#1a1a2e;border-radius:inherit;"><text x="50%" y="42%" dominant-baseline="middle" text-anchor="middle" fill="#ff8c00" font-size="9" font-weight="800" font-family="Arial">UPI</text><path d="M16 31h16M24 27l4-4-4-4" stroke="#ff8c00" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  },
];

function App() {
  const [mobile, setMobile] = useState('');
  const [clickId, setClickId] = useState<string | null>(null);
  const [selectedApp, setSelectedApp] = useState<UpiApp>('GPAY');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [countdown, setCountdown] = useState(60);

  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const deadlineRef = useRef<number>(0);
  const orderIdRef = useRef<string>('');
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const m = params.get('mobile');
    const c = params.get('click_id') || params.get('clickid') || params.get('subid') || params.get('sub_id') || '';
    if (m) setMobile(m);
    setClickId(c);
  }, []);

  // Click-outside closes dropdown
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, []);

  const startCountdown = () => {
    setCountdown(60);
    countdownRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          if (countdownRef.current) clearInterval(countdownRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const stopCountdown = () => {
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
  };

  const setSubscriberCookie = (mobileNum: string) => {
    const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toUTCString();
    document.cookie = `subscriber_mobile=${encodeURIComponent(mobileNum)}; expires=${expires}; path=/; domain=.kathalok.in; SameSite=Lax`;
  };

  const pollOrderStatus = (orderId: string) => {
    if (Date.now() >= deadlineRef.current) {
      // Timed out
      stopCountdown();
      setPhase('timeout');
      return;
    }

    fetch(`${STATUS_API}/${orderId}/`)
      .then((res) => res.json())
      .then((data) => {
        const status = (
          data.status || data.order_status || data.cf_status || ''
        ).toString().toUpperCase();

        if (['ACTIVE', 'SUCCESS', 'PAID'].includes(status)) {
          stopCountdown();
          setPhase('success');
          // Set cookie if mobile number is in response
          const mobileNum = data.mobile_number || mobile;
          if (mobileNum) setSubscriberCookie(mobileNum);
          // Redirect after 1.5s
          setTimeout(() => {
            window.location.href = 'https://kathalok.in/?login_success=1';
          }, 1500);
        } else {
          // Still pending — retry after 3s if time remains
          pollTimerRef.current = setTimeout(() => pollOrderStatus(orderId), POLL_INTERVAL_MS);
        }
      })
      .catch(() => {
        // Network error — keep retrying silently if time remains
        pollTimerRef.current = setTimeout(() => pollOrderStatus(orderId), POLL_INTERVAL_MS);
      });
  };

  const planId = 'weekly_plan';

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mobile || mobile.length < 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!selectedApp) {
      setError('Please select a UPI app to continue.');
      return;
    }
    setLoading(true);
    setError('');

    try {
      // ── STEP 1: Create subscription ─────────────────────────────────
      const payload: Record<string, string> = {
        lp_id: '14',
        mobile_number: mobile,
        cashfree_plan_id: planId,
      };
      if (clickId) payload.click_id = clickId;

      const res1 = await fetch(`${API_URL}/api/v1/subscriptions/lp-click-subscription/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      });

      const type1 = res1.headers.get('content-type') || '';
      let data1: any = {};
      if (type1.includes('application/json')) {
        data1 = await res1.json();
      } else {
        const text = await res1.text();
        try { data1 = JSON.parse(text); } catch (_) { data1 = { raw: text }; }
      }

      // Already subscribed → redirect home
      if (data1.is_subscribed) {
        const mobileNum = data1.mobile_number;
        if (mobileNum) setSubscriberCookie(mobileNum);
        window.location.href = 'https://kathalok.in/';
        return;
      }

      if (!res1.ok) {
        throw new Error(data1.detail || data1.message || data1.error || 'Failed to create subscription.');
      }

      // Extract order_id from step 1 response (try all possible field names)
      const orderId =
        data1.order_id ||
        data1.cf_subscription_id ||
        data1.subscription_id ||
        data1.data?.order_id ||
        data1.data?.cf_subscription_id ||
        data1.data?.subscription_id;

      if (!orderId) throw new Error('Could not get subscription ID. Please try again.');
      orderIdRef.current = orderId;

      // ── STEP 2: Raise Auth — get UPI intent deep-links ──────────────
      const res2 = await fetch(
        `${API_URL}/api/v1/subscriptions/intent-subscription/${orderId}/`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        }
      );

      const type2 = res2.headers.get('content-type') || '';
      let data2: any = {};
      if (type2.includes('application/json')) {
        data2 = await res2.json();
      } else {
        const text = await res2.text();
        try { data2 = JSON.parse(text); } catch (_) { data2 = { raw: text }; }
      }

      if (!res2.ok) {
        throw new Error(data2.detail || data2.message || data2.error || 'Failed to get payment link.');
      }

      const upiIntentData =
        data2.cashfree?.data?.payload?.upiIntentData ||
        data2.data?.cashfree?.data?.payload?.upiIntentData ||
        data2.upiIntentData;

      if (!upiIntentData) throw new Error('Payment links not available. Please try again.');

      // ── STEP 3: Detect OS and fire deep-link ────────────────────────
      const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
      const linkMap: Record<string, string> = isIos
        ? upiIntentData.iosAuthAppLinks || {}
        : upiIntentData.androidAuthAppLinks || {};

      const deepLink = linkMap[selectedApp] || linkMap['DEFAULT'];
      if (!deepLink) throw new Error('No UPI link found for the selected app. Please try another.');

      // ── STEP 4: Redirect to UPI app + start polling ──────────────────
      setPhase('redirecting');
      window.location.href = deepLink;

      // Small delay then switch to polling phase (browser may not navigate away on desktop)
      setTimeout(() => {
        setPhase('polling');
        setLoading(false);
        deadlineRef.current = Date.now() + POLL_TIMEOUT_MS;
        startCountdown();
        pollOrderStatus(orderId);
      }, 2000);

    } catch (err: any) {
      setError(err.message || 'A network error occurred. Please try again.');
      setLoading(false);
    }
  };



  // ── Post-redirect UI states ──────────────────────────────────────────
  if (phase === 'success') {
    return (
      <div className="page">
        <main className="card">
          <div className="logo">Katha<span>lok</span></div>
          <div className="phase-box success-box">
            <CheckCircle size={48} color="#4ade80" strokeWidth={1.5} />
            <p className="phase-title">Payment Successful!</p>
            <p className="phase-sub">Logging you in to Kathalok…</p>
          </div>
        </main>
      </div>
    );
  }

  if (phase === 'timeout') {
    return (
      <div className="page">
        <main className="card">
          <div className="logo">Katha<span>lok</span></div>
          <div className="phase-box timeout-box">
            <Clock size={48} color="#fb923c" strokeWidth={1.5} />
            <p className="phase-title">Verification Timed Out</p>
            <p className="phase-sub">
              If you completed the payment, your access will be activated shortly.
              <br /><br />
              <a href="https://kathalok.in/" className="try-link">Try signing in →</a>
            </p>
          </div>
        </main>
      </div>
    );
  }

  if (phase === 'polling' || phase === 'redirecting') {
    return (
      <div className="page">
        <main className="card">
          <div className="logo">Katha<span>lok</span></div>
          <div className="phase-box polling-box">
            <Loader2 size={48} color="#ffb52e" strokeWidth={1.5} className="spin" />
            <p className="phase-title">
              {phase === 'redirecting' ? 'Opening UPI App…' : 'Verifying Payment…'}
            </p>
            <p className="phase-sub">
              {phase === 'redirecting'
                ? 'Complete the UPI mandate in the app, then come back here.'
                : `Checking payment status — please wait up to ${countdown}s`}
            </p>
            {phase === 'polling' && (
              <div className="countdown-bar">
                <div
                  className="countdown-fill"
                  style={{ width: `${(countdown / 60) * 100}%` }}
                />
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  // ── Default form UI ──────────────────────────────────────────────────
  return (
    <div className="page">
      <main className="card">
        <div className="logo">Katha<span>lok</span></div>
        <p className="subtitle">Select your UPI app &amp; start listening</p>

        <form id="subscriptionForm" onSubmit={handleSubscribe} noValidate>
          <div className="form-row">
            <input
              id="mobile"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              maxLength={10}
              placeholder="Enter Mobile Number"
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
              required
            />
          </div>

          {/* UPI selector + Continue button row */}
          <div className="pay-row">
            <div className="pay-via-wrap" ref={dropdownRef}>
              <button
                type="button"
                id="upiDropdownBtn"
                className="pay-via-btn"
                onClick={() => setDropdownOpen((o) => !o)}
              >
                <span
                  className="pay-via-icon"
                  dangerouslySetInnerHTML={{ __html: UPI_APPS.find((a) => a.id === selectedApp)?.icon || '' }}
                />
                <span className="pay-via-chevron">▾</span>
              </button>

              {dropdownOpen && (
                <div className="upi-dropdown-list">
                  {UPI_APPS.map((app) => (
                    <button
                      key={app.id}
                      type="button"
                      className={`upi-drop-item${selectedApp === app.id ? ' active' : ''}`}
                      onClick={() => { setSelectedApp(app.id); setDropdownOpen(false); }}
                    >
                      <span
                        className="upi-drop-icon"
                        dangerouslySetInnerHTML={{ __html: app.icon }}
                      />
                      <span className="upi-drop-label">{app.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Continue button */}
            <button id="continueBtn" type="submit" className="continue-btn" disabled={loading}>
              {loading ? 'WAIT…' : 'CONTINUE'}
            </button>
          </div>

          {error && (
            <div className="status error" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginTop: '10px' }}>
              <ShieldCheck size={16} />
              <span>{error}</span>
            </div>
          )}
          <button id="continueBtn" type="submit" disabled={loading}>
            {loading ? 'PLEASE WAIT...' : 'CONTINUE TO LISTEN'}
          </button>
        </form>
      </main>
    </div>
  );
}

export default App;
