"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  BookOpen,
  FileText,
  FileCheck2,
  Megaphone,
  MessageSquare,
  ArrowRight,
} from "lucide-react";
import type {
  GlobalSearchResponse,
  SearchCategory,
  SearchResultCategory,
} from "@/services/search";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusChip } from "@/components/shared/status-chip";
import { formatDhaka } from "@/lib/datetime";
import { cn } from "@/lib/utils";

interface SearchResultsViewProps {
  initialData: GlobalSearchResponse;
  initialCategory?: SearchCategory;
}

const TABS: Array<{
  key: SearchCategory;
  label: string;
}> = [
  { key: "all", label: "All" },
  { key: "courses", label: "Courses" },
  { key: "materials", label: "Materials" },
  { key: "assignments", label: "Assignments" },
  { key: "announcements", label: "Announcements" },
  { key: "discussions", label: "Discussions" },
];

const CATEGORY_META: Record<
  SearchResultCategory,
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  courses: { label: "Course", icon: BookOpen },
  materials: { label: "Material", icon: FileText },
  assignments: { label: "Assignment", icon: FileCheck2 },
  announcements: { label: "Announcement", icon: Megaphone },
  discussions: { label: "Discussion", icon: MessageSquare },
};

export function SearchResultsView({
  initialData,
  initialCategory = "all",
}: SearchResultsViewProps) {
  const router = useRouter();
  const [queryInput, setQueryInput] = React.useState(initialData.query);
  const [activeCategory, setActiveCategory] =
    React.useState<SearchCategory>(initialCategory);

  React.useEffect(() => {
    setQueryInput(initialData.query);
  }, [initialData.query]);

  const filteredResults = React.useMemo(() => {
    if (activeCategory === "all") return initialData.results;
    return initialData.results.filter((r) => r.category === activeCategory);
  }, [initialData.results, activeCategory]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = queryInput.trim();
    const params = new URLSearchParams();
    if (trimmed) params.set("q", trimmed);
    if (activeCategory !== "all") params.set("category", activeCategory);
    router.push(`/search${params.toString() ? `?${params.toString()}` : ""}`);
  };

  return (
    <div className="space-y-6">
      {/* Search Bar */}
      <form
        onSubmit={handleSearchSubmit}
        className="flex flex-col sm:flex-row gap-3"
      >
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Search courses, lecture materials, assignments, announcements, discussions..."
            aria-label="Search ELMS"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-surface text-sm text-foreground placeholder:text-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover text-sm font-semibold transition-colors shrink-0"
        >
          Search
        </button>
      </form>

      {/* Category Filter Tabs */}
      <div className="border-b border-border overflow-x-auto scrollbar-none">
        <nav
          role="tablist"
          aria-label="Search Result Categories"
          className="flex items-center gap-1.5 py-2 min-w-max"
        >
          {TABS.map((tab) => {
            const count = initialData.counts[tab.key];
            const isActive = activeCategory === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveCategory(tab.key)}
                className={cn(
                  "px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted hover:text-foreground hover:bg-surface-muted"
                )}
              >
                {tab.label} ({count})
              </button>
            );
          })}
        </nav>
      </div>

      {/* Results List */}
      {initialData.query.length < 2 ? (
        <EmptyState
          icon={Search}
          title="Enter at least 2 characters to search"
          description="Search across your accessible courses, learning materials, assignments, announcements, and discussion threads."
        />
      ) : filteredResults.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No Matching Results"
          description={`No accessible items matched "${initialData.query}" in this category.`}
        />
      ) : (
        <div className="space-y-3">
          {filteredResults.map((item) => {
            const meta = CATEGORY_META[item.category];
            const Icon = meta.icon;

            return (
              <Link
                key={`${item.category}-${item.id}`}
                href={item.href}
                className="block rounded-2xl border border-border bg-surface p-4 sm:p-5 shadow-xs hover:border-primary/40 hover:shadow-sm transition-all group"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-surface-muted text-foreground text-[11px] font-semibold">
                        <Icon className="w-3 h-3 text-primary" />
                        <span>{meta.label}</span>
                      </span>
                      {item.courseCode && (
                        <StatusChip
                          status="submitted"
                          customLabel={item.courseCode}
                        />
                      )}
                      <span className="text-[11px] text-muted">
                        Updated {formatDhaka(item.updatedAt)}
                      </span>
                    </div>

                    <h3 className="text-sm sm:text-base font-bold text-foreground group-hover:text-primary transition-colors">
                      {item.title}
                    </h3>

                    {item.snippet && (
                      <p className="text-xs text-muted line-clamp-2 leading-relaxed">
                        {item.snippet}
                      </p>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary shrink-0 sm:mt-1">
                    <span>Open</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
