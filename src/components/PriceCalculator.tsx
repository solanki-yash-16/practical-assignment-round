'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  Sparkles,
  Tag,
  Users,
  ShieldCheck,
  ArrowRight,
  Loader2,
  Building2,
} from 'lucide-react';
import {
  ADDON_CATALOG,
  calculatePricing,
  formatInr,
  type AddonKey,
} from '@/lib/pricing';
import { formatDateDDMMYYYY } from '@/lib/date';
import { toast } from 'sonner';
import type { Cohort, Course, DeliveryMode, Track } from '@/types/database';

interface PriceCalculatorProps {
  tracks: Track[];
  courses: Course[];
  cohorts: Cohort[];
  initialTrackSlug?: string;
  publicCoupons?: Array<{
    code: string;
    discount_type: 'percent' | 'fixed';
    discount_value: number;
  }>;
}

export function PriceCalculator({
  tracks,
  courses,
  cohorts,
  initialTrackSlug,
  publicCoupons = [],
}: PriceCalculatorProps) {
  const router = useRouter();

  const defaultTrackId =
    tracks.find((t) => t.slug === initialTrackSlug)?.id || tracks[0]?.id || '';
  const [selectedTrackId, setSelectedTrackId] = useState(defaultTrackId);

  const trackCourses = useMemo(
    () => courses.filter((c) => c.track_id === selectedTrackId),
    [courses, selectedTrackId]
  );

  const [rawCourseId, setSelectedCourseId] = useState(
    trackCourses[0]?.id || courses[0]?.id || ''
  );

  const selectedCourseId = useMemo(() => {
    if (trackCourses.some((c) => c.id === rawCourseId)) return rawCourseId;
    return trackCourses[0]?.id || courses[0]?.id || '';
  }, [trackCourses, rawCourseId, courses]);

  const activeCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) || courses[0],
    [courses, selectedCourseId]
  );

  const courseCohorts = useMemo(
    () =>
      cohorts.filter(
        (ch) => ch.course_id === activeCourse?.id && !ch.is_archived
      ),
    [cohorts, activeCourse]
  );

  const [mode, setMode] = useState<DeliveryMode>('cohort');
  const [rawCohortId, setSelectedCohortId] = useState<string>(
    courseCohorts[0]?.id || ''
  );

  const selectedCohortId = useMemo(() => {
    if (courseCohorts.some((c) => c.id === rawCohortId)) return rawCohortId;
    return courseCohorts[0]?.id || '';
  }, [courseCohorts, rawCohortId]);

  const [seats, setSeats] = useState<number>(1);
  const [corporateOrgName, setCorporateOrgName] = useState('');
  const [addons, setAddons] = useState<AddonKey[]>(['certificate']);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState('');
  const didAutoApplyRef = useRef(false);
  const [gateway, setGateway] = useState<'demo_gateway' | 'razorpay'>('razorpay');

  const activeCohort = courseCohorts.find((c) => c.id === selectedCohortId) || null;
  const remainingSeats =
    mode !== 'self_paced' && activeCohort
      ? Math.max(0, activeCohort.seat_cap - activeCohort.seats_taken)
      : null;
  const maxSelectableSeats =
    remainingSeats !== null ? Math.max(1, remainingSeats) : 30;
  const effectiveSeats = Math.min(seats, maxSelectableSeats);

  // Instant client-side calculation for 0ms slider responsiveness
  const instantBreakdown = useMemo(() => {
    if (!activeCourse) return null;
    return calculatePricing({
      basePriceInr: activeCourse.base_price_inr,
      selfPacedDiscountPct: activeCourse.self_paced_discount_pct,
      corporateMultiplier: Number(activeCourse.corporate_multiplier),
      mode,
      seats: effectiveSeats,
      addons,
      cohortStartDate: activeCohort?.start_date || null,
      coupon: null,
    });
  }, [activeCourse, mode, effectiveSeats, addons, activeCohort]);

  const [serverBreakdown, setServerBreakdown] = useState(instantBreakdown);
  const [couponLoading, setCouponLoading] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (didAutoApplyRef.current || !activeCourse) return;
    const urlCode = (
      new URLSearchParams(window.location.search).get('coupon') || ''
    )
      .trim()
      .toUpperCase();
    if (!urlCode) return;
    didAutoApplyRef.current = true;
    fetch('/api/pricing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: activeCourse.id,
        cohortId: mode === 'self_paced' ? null : selectedCohortId || null,
        mode,
        seats: effectiveSeats,
        addons,
        couponCode: urlCode,
      }),
    })
      .then(async (res) => {
        const data = await res.json();
        setCouponInput(urlCode);
        if (res.ok && data.breakdown) {
          setServerBreakdown(data.breakdown);
          setAppliedCouponCode(urlCode);
        }
      })
      .catch(() => {});
  }, [activeCourse, addons, effectiveSeats, mode, selectedCohortId]);

  // Keep serverBreakdown in sync whenever options change while a coupon is applied
  useEffect(() => {
    if (!appliedCouponCode || !activeCourse) return;
    let active = true;
    fetch('/api/pricing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: activeCourse.id,
        cohortId: mode === 'self_paced' ? null : selectedCohortId || null,
        mode,
        seats: effectiveSeats,
        addons,
        couponCode: appliedCouponCode,
      }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (active && data.breakdown) {
          setServerBreakdown(data.breakdown);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [appliedCouponCode, activeCourse, mode, effectiveSeats, addons, selectedCohortId]);

  async function applyCoupon(codeToApply?: string) {
    if (!activeCourse) return;
    const code = (codeToApply ?? couponInput).trim().toUpperCase();
    if (!code) {
      setAppliedCouponCode('');
      setServerBreakdown(instantBreakdown);
      return;
    }

    setCouponLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/pricing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: activeCourse.id,
          cohortId: mode === 'self_paced' ? null : selectedCohortId || null,
          mode,
          seats: effectiveSeats,
          addons,
          couponCode: code,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.breakdown) setServerBreakdown(data.breakdown);
        const msg = data.error || 'Could not validate coupon.';
        // Coupon error is already displayed under the coupon input above
        // setErrorMsg(msg);
        toast.error(msg);
        return;
      }
      if (data.breakdown) {
        setServerBreakdown(data.breakdown);
        if (data.breakdown.couponError) {
          toast.error(data.breakdown.couponError);
        } else {
          setAppliedCouponCode(code);
          toast.success(`Coupon ${code} applied!`);
        }
      }
    } catch {
      setErrorMsg('Could not validate coupon right now.');
    } finally {
      setCouponLoading(false);
    }
  }

  function toggleAddon(key: AddonKey) {
    setAddons((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

  function loadRazorpayScript(): Promise<boolean> {
    return new Promise((resolve) => {
      if (typeof window !== 'undefined' && 'Razorpay' in window) {
        resolve(true);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  }

  async function finalizeCheckout(rzpPayload?: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) {
    if (!activeCourse) return;
    const res = await fetch('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: activeCourse.id,
        cohortId: mode === 'self_paced' ? null : selectedCohortId || null,
        mode,
        seats: effectiveSeats,
        corporateOrgName: mode === 'corporate' ? corporateOrgName : undefined,
        addons,
        couponCode: appliedCouponCode || undefined,
        paymentGateway: gateway,
        ...rzpPayload,
      }),
    });

    if (res.status === 401) {
      router.push('/login?next=/#calculator');
      return;
    }

    const data = await res.json();
    if (!res.ok) {
      const msg = data.error || 'Checkout failed.';
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    toast.success('Enrolment confirmed! Redirecting to your dashboard...');
    router.push(`/dashboard?enrolled=${data.enrolmentId}`);
  }

  async function handleCheckout() {
    if (!activeCourse) return;
    setCheckoutLoading(true);
    setErrorMsg(null);

    try {
      if (gateway === 'razorpay') {
        const loaded = await loadRazorpayScript();
        if (!loaded) {
          setErrorMsg('Could not load Razorpay Checkout SDK.');
          setCheckoutLoading(false);
          return;
        }

        const orderRes = await fetch('/api/razorpay/order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            courseId: activeCourse.id,
            cohortId: mode === 'self_paced' ? null : selectedCohortId || null,
            mode,
            seats: effectiveSeats,
            addons,
            couponCode: appliedCouponCode || undefined,
          }),
        });

        if (orderRes.status === 401) {
          router.push('/login?next=/#calculator');
          return;
        }

        const orderData = await orderRes.json();
        if (!orderRes.ok) {
          setErrorMsg(orderData.error || 'Failed to initiate Razorpay order.');
          setCheckoutLoading(false);
          return;
        }

        type RzpResponse = {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        };
        const RazorpayCtor = (
          window as unknown as {
            Razorpay: new (opts: Record<string, unknown>) => { open: () => void };
          }
        ).Razorpay;

        const rzp = new RazorpayCtor({
          key: orderData.keyId,
          amount: orderData.amount,
          currency: orderData.currency,
          name: 'PT Learn Academy',
          description: orderData.courseTitle,
          order_id: orderData.orderId,
          prefill: { email: orderData.userEmail },
          theme: { color: '#EA580C' },
          handler: async (response: RzpResponse) => {
            await finalizeCheckout({
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            setCheckoutLoading(false);
          },
          modal: {
            ondismiss: () => setCheckoutLoading(false),
          },
        });
        rzp.open();
        return;
      }

      await finalizeCheckout();
    } catch {
      setErrorMsg('Network error during checkout.');
      setCheckoutLoading(false);
    }
  }

  const display = appliedCouponCode && serverBreakdown ? serverBreakdown : instantBreakdown;

  if (!activeCourse || !display) return null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Configuration Column */}
      <div className="lg:col-span-7 space-y-6 rounded-2xl border border-stone-200 bg-white p-6 sm:p-8 shadow-sm">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700">
            <Sparkles className="h-3.5 w-3.5" />
            Transactional Per-Enrolment · Zero Subscriptions
          </span>
          <h3 className="mt-3 text-2xl font-bold text-slate-900">
            Configure your enrolment
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            Pick a track, delivery format, seats, and optional career add-ons for an instant tax-inclusive quote.
          </p>
        </div>

        {/* 1. Track & Course */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              1. Learning Track
            </label>
            <select
              value={selectedTrackId}
              onChange={(e) => setSelectedTrackId(e.target.value)}
              className="w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-orange-500 focus:outline-none"
            >
              {tracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              2. Course Program
            </label>
            <select
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-orange-500 focus:outline-none"
            >
              {trackCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.level})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 2. Delivery Mode */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
            3. Delivery Mode
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(
              [
                { id: 'cohort', label: 'Live Cohort', sub: 'Mentor-led + Early-bird' },
                {
                  id: 'self_paced',
                  label: 'Self-Paced',
                  sub: `${activeCourse.self_paced_discount_pct}% lower base`,
                },
                { id: 'corporate', label: 'Corporate', sub: 'Team invoicing & reports' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`rounded-xl border p-3 text-left transition-all ${
                  mode === opt.id
                    ? 'border-orange-600 bg-orange-50/70 ring-1 ring-orange-600'
                    : 'border-stone-200 bg-white hover:border-stone-300'
                }`}
              >
                <div className="text-sm font-bold text-slate-900">{opt.label}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{opt.sub}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Cohort Selector when live/corporate */}
        {mode !== 'self_paced' && courseCohorts.length > 0 && (
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Upcoming Cohort Intake
            </label>
            <select
              value={selectedCohortId}
              onChange={(e) => setSelectedCohortId(e.target.value)}
              className="w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-orange-500 focus:outline-none"
            >
              {courseCohorts.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name} · Starts {formatDateDDMMYYYY(ch.start_date)} (
                  {Math.max(0, ch.seat_cap - ch.seats_taken)} seats left)
                </option>
              ))}
            </select>
          </div>
        )}

        {/* 3. Seats & Volume Discount */}
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 shrink-0">
              <Users className="h-3.5 w-3.5 shrink-0" />
              4. Seats ({effectiveSeats}
              {remainingSeats !== null ? ` of ${remainingSeats} left` : ''})
            </label>
            <span className="text-xs font-semibold text-emerald-700">
              {effectiveSeats >= 20
                ? '20% Volume Discount Active'
                : effectiveSeats >= 10
                ? '15% Volume Discount Active'
                : effectiveSeats >= 5
                ? '10% Volume Discount Active'
                : '5+ seats unlock automatic group discount'}
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={maxSelectableSeats}
            disabled={remainingSeats === 0}
            value={effectiveSeats}
            onChange={(e) => setSeats(Number(e.target.value))}
            className="w-full accent-orange-600 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          />
          {remainingSeats === 0 && (
            <p className="mt-1 text-xs font-semibold text-rose-600">
              This cohort is full. Select another cohort or Self-Paced mode.
            </p>
          )}
          <div className="grid grid-cols-4 gap-1 text-[10px] sm:text-[11px] text-slate-400 mt-1">
            <span>1 seat</span>
            <span className="text-center">5 (10% off)</span>
            <span className="text-center">10 (15% off)</span>
            <span className="text-right">20+ (20% off)</span>
          </div>

          {mode === 'corporate' && (
            <div className="mt-3">
              <label className="block text-xs font-medium text-slate-600 mb-1 flex items-center gap-1">
                <Building2 className="h-3.5 w-3.5" /> Organization Name (for GST Invoice)
              </label>
              <input
                type="text"
                value={corporateOrgName}
                onChange={(e) => setCorporateOrgName(e.target.value)}
                placeholder="e.g. XYZ Technologies Pvt Ltd"
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-orange-500 focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* 4. Add-ons */}
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
            5. Optional Add-ons
          </label>
          <div className="space-y-2.5">
            {ADDON_CATALOG.map((addon) => {
              const checked = addons.includes(addon.key);
              return (
                <button
                  key={addon.key}
                  type="button"
                  onClick={() => toggleAddon(addon.key)}
                  className={`w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border p-3.5 text-left transition-all ${
                    checked
                      ? 'border-orange-600 bg-orange-50/70 ring-1 ring-orange-600'
                      : 'border-stone-200 hover:border-stone-300'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        checked
                          ? 'border-orange-600 bg-orange-600 text-white'
                          : 'border-stone-300 bg-white'
                      }`}
                    >
                      {checked && <Check className="h-3.5 w-3.5" />}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900">
                        {addon.label}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">{addon.description}</div>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-slate-800 shrink-0 pl-8 sm:pl-3">
                    +{formatInr(addon.priceInr)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Summary & Checkout Column */}
      <div className="lg:col-span-5 rounded-2xl border border-slate-900/10 bg-slate-900 text-white p-5 sm:p-8 shadow-xl lg:sticky lg:top-24">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-orange-400">
              Instant Tax-Inclusive Quote
            </p>
            <h4 className="text-lg font-bold mt-0.5">{activeCourse.title}</h4>
          </div>
          <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-mono shrink-0">
            {effectiveSeats} {effectiveSeats === 1 ? 'seat' : 'seats'}
          </span>
        </div>

        {/* Coupon Input */}
        <div className="mt-5">
          <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5 mb-2">
            <Tag className="h-3.5 w-3.5 text-orange-400" />
            Have a coupon? Try <code className="text-orange-300">PTLEARN10</code>
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
              placeholder="Enter code"
              className="flex-1 min-w-0 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-sm text-white placeholder:text-slate-400 focus:border-orange-500 focus:outline-none uppercase"
            />
            <button
              type="button"
              onClick={() => applyCoupon()}
              disabled={
                couponLoading ||
                !couponInput.trim() ||
                Boolean(
                  appliedCouponCode &&
                    !display.couponError &&
                    display.couponDiscountInr > 0 &&
                    couponInput.trim().toUpperCase() === appliedCouponCode
                )
              }
              className="shrink-0 rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {couponLoading
                ? '...'
                : appliedCouponCode &&
                  !display.couponError &&
                  display.couponDiscountInr > 0 &&
                  couponInput.trim().toUpperCase() === appliedCouponCode
                ? 'Applied'
                : 'Apply'}
            </button>
          </div>
          {display.couponError && (
            <p className="mt-1.5 text-xs text-rose-400">{display.couponError}</p>
          )}
          {appliedCouponCode && !display.couponError && display.couponDiscountInr > 0 && (
            <p className="mt-1.5 text-xs text-emerald-400">
              Coupon {appliedCouponCode} applied!
            </p>
          )}
          {publicCoupons.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {publicCoupons.map((c) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => {
                    setCouponInput(c.code);
                    applyCoupon(c.code);
                  }}
                  className="rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-[11px] font-mono text-orange-300 hover:bg-white/15 transition-colors"
                >
                  {c.code} (
                  {c.discount_type === 'percent'
                    ? `${c.discount_value}%`
                    : formatInr(c.discount_value)}
                  )
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Price Breakdown */}
        <div className="mt-6 space-y-2.5 text-sm border-t border-white/10 pt-5">
          <div className="flex justify-between text-slate-300">
            <span>Subtotal ({effectiveSeats} seat{effectiveSeats > 1 ? 's' : ''})</span>
            <span>{formatInr(display.subtotalInr)}</span>
          </div>
          {display.volumeDiscountInr > 0 && (
            <div className="flex justify-between text-emerald-400">
              <span>Volume discount ({display.volumeDiscountPct}%)</span>
              <span>-{formatInr(display.volumeDiscountInr)}</span>
            </div>
          )}
          {display.earlyBirdDiscountInr > 0 && (
            <div className="flex justify-between text-emerald-400">
              <span>Early-bird cohort discount (10%)</span>
              <span>-{formatInr(display.earlyBirdDiscountInr)}</span>
            </div>
          )}
          {display.couponDiscountInr > 0 && (
            <div className="flex justify-between text-emerald-400">
              <span>Coupon ({appliedCouponCode})</span>
              <span>-{formatInr(display.couponDiscountInr)}</span>
            </div>
          )}
          <div className="flex justify-between text-slate-300">
            <span>GST (18% included in total)</span>
            <span>{formatInr(display.taxInr)}</span>
          </div>

          <div className="flex items-baseline justify-between gap-2 border-t border-white/15 pt-4 mt-3">
            <div className="min-w-0">
              <span className="text-base font-bold">Total Payable</span>
              <span className="block text-[11px] text-slate-400">
                {formatInr(display.perSeatTotalInr)} / seat · Tax-inclusive
              </span>
            </div>
            <span className="text-2xl sm:text-3xl font-extrabold text-orange-400 shrink-0">
              {formatInr(display.totalInr)}
            </span>
          </div>
        </div>

        {/* Gateway selector */}
        <div className="mt-5">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Payment Gateway
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {(
              [
                { id: 'razorpay', label: 'Razorpay (UPI / Card)' },
                { id: 'demo_gateway', label: 'Instant Test' },
              ] as const
            ).map((gw) => (
              <button
                key={gw.id}
                type="button"
                onClick={() => setGateway(gw.id)}
                className={`rounded-lg py-2 font-semibold border transition-colors ${
                  gateway === gw.id
                    ? 'border-orange-500 bg-orange-600/20 text-orange-300'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {gw.label}
              </button>
            ))}
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-xl bg-rose-500/20 border border-rose-400/30 px-3.5 py-2.5 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        <button
          type="button"
          onClick={handleCheckout}
          disabled={checkoutLoading || remainingSeats === 0}
          className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-600/25 hover:bg-orange-500 transition-all disabled:opacity-60 cursor-pointer"
        >
          {checkoutLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Processing Enrolment...
            </>
          ) : (
            <>
              Complete Enrolment &amp; Get Invoice
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>

        <div className="mt-4 flex items-center justify-center gap-2 text-[11px] text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          PCI-compliant checkout · Accounting-ready GST invoice generated instantly
        </div>
      </div>
    </div>
  );
}
