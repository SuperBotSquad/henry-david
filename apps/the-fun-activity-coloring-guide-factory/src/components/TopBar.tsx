"use client";

import Link from "next/link";
import { BookOpen, HelpCircle, Images } from "lucide-react";
import { APP_VERSION } from "@/lib/version";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function TopBar({
  breadcrumbs = [],
  actions,
}: {
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
}) {
  return (
    <header className="h-14 bg-white border-b border-gray-200 px-5 flex items-center justify-between gap-4 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <Link
          href="/"
          className="flex items-center gap-2.5 font-bold text-gray-900 hover:text-blue-700 transition shrink-0"
          title="Return to Projects Hub"
        >
          <span className="w-8 h-8 rounded-lg bg-blue-700 text-white grid place-items-center">
            <BookOpen className="w-4 h-4" />
          </span>
          <span className="text-[15px] tracking-tight">Book Factory Studio</span>
        </Link>
        <span
          className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-semibold shrink-0"
          title="See CHANGELOG.md"
        >
          v{APP_VERSION}
        </span>

        {breadcrumbs.length > 0 && (
          <nav className="flex items-center gap-2 pl-3 ml-1 border-l border-gray-200 text-sm text-gray-500 min-w-0 overflow-hidden">
            {breadcrumbs.map((bc, idx) => (
              <span key={idx} className="flex items-center gap-2 min-w-0">
                {idx > 0 && <span className="text-gray-300">/</span>}
                {bc.href ? (
                  <Link href={bc.href} className="hover:text-gray-900 truncate">
                    {bc.label}
                  </Link>
                ) : (
                  <strong className="text-gray-900 font-semibold truncate">{bc.label}</strong>
                )}
              </span>
            ))}
          </nav>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {actions}
        <Link
          href="/media"
          title="Browse Shared & Project Media Library"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
        >
          <Images className="w-3.5 h-3.5" />
          <span>Media</span>
        </Link>
        <Link
          href="/help"
          title="Open Built-In Help Center (also available via GET /api/help)"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          <span>Help</span>
        </Link>
      </div>
    </header>
  );
}

