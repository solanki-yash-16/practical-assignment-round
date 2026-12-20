'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, Loader2 } from 'lucide-react';

interface ReEnrolButtonProps {
  targetCourseId: string;
  label: string;
}

export function ReEnrolButton({ targetCourseId, label }: ReEnrolButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleReEnrol() {
    setLoading(true);
    try {
      const res = await fetch('/api/re-enrol', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetCourseId }),
      });
      const data = await res.json();
      if (res.ok && data.enrolmentId) {
        router.push(`/learn/${data.enrolmentId}`);
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleReEnrol}
      disabled={loading}
      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-orange-600 transition-colors disabled:opacity-60 cursor-pointer"
    >
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
      {label}
    </button>
  );
}
