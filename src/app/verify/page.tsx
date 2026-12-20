'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Award, Loader2, Search } from 'lucide-react';

export default function VerifyIndexPage() {
  const router = useRouter();
  const [certId, setCertId] = useState('');
  const [isPending, startTransition] = useTransition();

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = certId.trim().toUpperCase();
    if (cleaned) {
      startTransition(() => {
        router.push(`/verify/${encodeURIComponent(cleaned)}`);
      });
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:py-20">
      <div className="rounded-3xl border border-stone-200 bg-white p-5 sm:p-10 shadow-sm text-center">
        <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-orange-600">
          <Award className="h-7 w-7" />
        </div>
        <h1 className="mt-5 text-2xl sm:text-3xl font-extrabold text-slate-900">
          Verify a PT Learn Certificate
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Enter the unique verification ID printed on any PT Learn certificate (e.g.{' '}
          <code className="font-mono text-slate-800">PTL-2026-8F4A2C</code>) to confirm
          authenticity.
        </p>

        <form onSubmit={handleSearch} className="mt-8 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              required
              value={certId}
              onChange={(e) => setCertId(e.target.value)}
              placeholder="PTL-2026-XXXXXX"
              className="w-full rounded-xl border border-stone-300 pl-10 pr-4 py-3 text-sm font-mono uppercase focus:border-orange-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-bold text-white hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {isPending ? 'Verifying...' : 'Verify ID'}
          </button>
        </form>
      </div>
    </div>
  );
}
