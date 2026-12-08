import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { globalSearch, searchQuerySchema } from "@/services/search";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const parsed = searchQuerySchema.safeParse({
    q: searchParams.get("q") ?? "",
    category: searchParams.get("category") ?? "all",
    limit: searchParams.get("limit") ?? 20,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Invalid search parameters.",
      },
      { status: 400 }
    );
  }

  try {
    const response = await globalSearch(
      { id: session.user.id, role: session.user.role },
      {
        query: parsed.data.q,
        category: parsed.data.category,
        limit: parsed.data.limit,
      }
    );

    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    console.error("[Global Search API] Error:", error);
    return NextResponse.json(
      { error: "Failed to execute global search" },
      { status: 500 }
    );
  }
}
