import type { Metadata } from 'next';
import Link from 'next/link';
import { Plus_Jakarta_Sans, Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { Toaster } from 'sonner';
import { Navbar } from '@/components/Navbar';

const jakarta = Plus_Jakarta_Sans({
  variable: '--font-heading',
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
});

const inter = Inter({
  variable: '--font-sans',
  subsets: ['latin'],
});

const jetbrains = JetBrains_Mono({
  variable: '--font-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'PT Learn — Cohort & Self-Paced Learning Platform',
  description:
    'Six career-defining learning tracks, live cohorts, verifiable certificates, and real teaching operations.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${inter.variable} ${jetbrains.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#FAF9F7] text-slate-900 font-sans selection:bg-orange-100 selection:text-orange-900 overflow-x-hidden">
        <Navbar />
        <main className="flex-1 min-w-0">{children}</main>
        <footer className="border-t border-stone-200 bg-white pt-8 pb-12 sm:py-8 mt-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-slate-500">
            <div className="flex items-center gap-2.5 font-medium text-slate-800">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-orange-600 text-xs font-bold text-white">
                PT
              </span>
              <span>PT Learn Academy · Six Tracks, One Owned Platform</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <Link href="/verify" className="whitespace-nowrap hover:text-orange-600 transition-colors">
                Verify Certificate
              </Link>
              <Link href="/#calculator" className="whitespace-nowrap hover:text-orange-600 transition-colors">
                Pricing Calculator
              </Link>
              <Link href="/login" className="whitespace-nowrap hover:text-orange-600 transition-colors">
                Portal Login
              </Link>
            </div>
          </div>
        </footer>
        <Toaster richColors position="top-right" closeButton />
      </body>
    </html>
  );
}
