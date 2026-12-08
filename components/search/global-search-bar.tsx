"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  Loader2,
  BookOpen,
  FileText,
  FileCheck2,
  Megaphone,
  MessageSquare,
  ArrowRight,
  X,
} from "lucide-react";
import type {
  GlobalSearchResponse,
  SearchResultCategory,
  SearchResultItem,
} from "@/services/search";

const CATEGORY_LABELS: Record<SearchResultCategory, string> = {
  courses: "Courses",
  materials: "Materials",
  assignments: "Assignments",
  announcements: "Announcements",
  discussions: "Discussions",
};

const CATEGORY_ICONS: Record<
  SearchResultCategory,
  React.ComponentType<{ className?: string }>
> = {
  courses: BookOpen,
  materials: FileText,
  assignments: FileCheck2,
  announcements: Megaphone,
  discussions: MessageSquare,
};

export function GlobalSearchBar() {
  const router = useRouter();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const [query, setQuery] = React.useState("");
  const [isOpen, setIsOpen] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [response, setResponse] = React.useState<GlobalSearchResponse | null>(
    null
  );

  // Keyboard shortcut: Ctrl+K / Cmd+K to focus, Escape to close
  React.useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
      } else if (e.key === "Escape") {
        setIsOpen(false);
        inputRef.current?.blur();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Close dropdown on outside click
  React.useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Debounced search fetch
  React.useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResponse(null);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsLoading(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}&limit=10`,
          { signal: controller.signal, cache: "no-store" }
        );
        if (res.ok) {
          const data = (await res.json()) as GlobalSearchResponse;
          setResponse(data);
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        console.error("Global search fetch error:", err);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length === 0) return;
    setIsOpen(false);
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  const groupedResults = React.useMemo(() => {
    if (!response?.results.length) return [];
    const groups = new Map<SearchResultCategory, SearchResultItem[]>();
    for (const item of response.results) {
      const list = groups.get(item.category) ?? [];
      list.push(item);
      groups.set(item.category, list);
    }
    return Array.from(groups.entries());
  }, [response]);

  const trimmedQuery = query.trim();
  const showDropdown = isOpen && trimmedQuery.length >= 2;

  return (
    <div ref={containerRef} className="relative flex items-center">
      {/* Mobile icon link to /search */}
      <Link
        href="/search"
        aria-label="Open global search"
        className="sm:hidden p-2 rounded-lg text-muted hover:text-foreground hover:bg-surface-muted transition-colors"
      >
        <Search className="w-5 h-5" />
      </Link>

      {/* Desktop / Tablet search bar */}
      <form onSubmit={handleSubmit} className="hidden sm:block relative">
        <Search
          className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          placeholder="Search courses, materials, assignments..."
          aria-label="Global search"
          className="w-56 md:w-64 lg:w-80 pl-9 pr-14 py-1.5 rounded-xl border border-border bg-surface-muted/50 text-xs text-foreground placeholder:text-muted/70 focus:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-all"
        />

        {query.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setResponse(null);
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-muted hover:text-foreground"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <kbd className="hidden lg:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-border bg-surface text-[10px] font-mono text-muted absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
            Ctrl+K
          </kbd>
        )}
      </form>

      {/* Quick-results dropdown */}
      {showDropdown && (
        <div
          role="region"
          aria-label="Search suggestions"
          className="hidden sm:block absolute right-0 sm:left-0 top-full mt-2 w-96 max-w-[90vw] rounded-2xl border border-border bg-surface shadow-xl z-50 overflow-hidden"
        >
          {isLoading ? (
            <div className="p-5 flex items-center justify-center gap-2 text-xs text-muted">
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
              <span>Searching...</span>
            </div>
          ) : groupedResults.length === 0 ? (
            <div className="p-5 text-center space-y-1">
              <p className="text-xs font-semibold text-foreground">
                No matches found for &ldquo;{trimmedQuery}&rdquo;
              </p>
              <p className="text-[11px] text-muted">
                Try another keyword or press Enter for full search.
              </p>
            </div>
          ) : (
            <div className="max-h-96 overflow-y-auto divide-y divide-border/70">
              {groupedResults.map(([cat, items]) => {
                const Icon = CATEGORY_ICONS[cat];
                return (
                  <div key={cat} className="p-2">
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted flex items-center gap-1.5">
                      <Icon className="w-3 h-3" />
                      <span>{CATEGORY_LABELS[cat]}</span>
                    </div>
                    <div className="space-y-0.5">
                      {items.map((item) => (
                        <Link
                          key={`${item.category}-${item.id}`}
                          href={item.href}
                          onClick={() => setIsOpen(false)}
                          className="block px-2.5 py-2 rounded-xl hover:bg-surface-muted transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-foreground truncate">
                              {item.title}
                            </span>
                            {item.courseCode && (
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-primary/10 text-primary shrink-0">
                                {item.courseCode}
                              </span>
                            )}
                          </div>
                          {item.snippet && (
                            <p className="text-[11px] text-muted line-clamp-1 mt-0.5">
                              {item.snippet}
                            </p>
                          )}
                        </Link>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="p-2 border-t border-border bg-surface-muted/40">
            <Link
              href={`/search?q=${encodeURIComponent(trimmedQuery)}`}
              onClick={() => setIsOpen(false)}
              className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-primary hover:bg-surface-muted transition-colors"
            >
              <span>View all results for &ldquo;{trimmedQuery}&rdquo;</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
