import * as React from "react";
import { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import {
  globalSearch,
  searchQuerySchema,
  SearchCategory,
} from "@/services/search";
import { PageHeader } from "@/components/shared/page-header";
import { SearchResultsView } from "@/components/search/search-results-view";

export const metadata: Metadata = {
  title: "Global Search | RUET ELMS",
  description:
    "Search across courses, learning materials, assignments, announcements, and discussions.",
};

export default async function GlobalSearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string }>;
}) {
  const user = await requireUser();
  const resolvedParams = await searchParams;

  const parsed = searchQuerySchema.safeParse({
    q: resolvedParams.q ?? "",
    category: resolvedParams.category ?? "all",
    limit: 50,
  });

  const query = parsed.success ? parsed.data.q : "";
  const initialCategory: SearchCategory = parsed.success
    ? parsed.data.category
    : "all";

  const initialData = await globalSearch(
    { id: user.id, role: user.role },
    { query, category: "all", limit: 50 }
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Global Search"
        subtitle="Find courses, lecture materials, assignments, announcements, and discussion threads"
        breadcrumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Search" },
        ]}
      />

      <SearchResultsView
        initialData={initialData}
        initialCategory={initialCategory}
      />
    </div>
  );
}
