import { NextResponse } from "next/server";
import { PageService } from "@/services/page-service";
import { CacheService } from "@/services/cache-service";
import { NavPage } from "@/types";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawParentId = searchParams.get("parentId")?.trim() || null;

    // Lazy-loading mode: return only direct children of parentId (or root nodes when parentId="root")
    if (rawParentId !== null) {
      if (rawParentId.length > 128) {
        return NextResponse.json(
          { success: false, error: "Invalid parentId parameter" },
          { status: 400 }
        );
      }

      const targetParentId = rawParentId === "root" || rawParentId === "" ? null : rawParentId;
      const children = await PageService.getHierarchyChildren(targetParentId, false);

      return NextResponse.json(
        {
          success: true,
          source: "lazy",
          tree: children,
        },
        {
          headers: {
            "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
          },
        }
      );
    }

    const rawNodeId = searchParams.get("nodeId")?.trim() || null;
    const isSpecificBranch = Boolean(rawNodeId && rawNodeId !== "all");

    // Reject overly long nodeId values to avoid cache key abuse
    if (rawNodeId && rawNodeId.length > 128) {
      return NextResponse.json(
        { success: false, error: "Invalid nodeId parameter" },
        { status: 400 }
      );
    }

    const cacheKey = isSpecificBranch && rawNodeId
      ? CacheService.keys.hierarchyBranch(rawNodeId)
      : CacheService.keys.hierarchy();

    // 1. Check Redis Cache for sub-5ms response (public-only keys)
    const cachedTree = await CacheService.get<NavPage[]>(cacheKey);
    if (cachedTree) {
      return NextResponse.json(
        {
          success: true,
          source: "cache",
          tree: cachedTree,
        },
        {
          headers: {
            "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
          },
        }
      );
    }

    // 2. Fetch public-only hierarchy from DB / PageService
    const fullTree = await PageService.getHierarchyTree(false);

    let resultTree = fullTree;
    let shouldCache = !isSpecificBranch;

    // Filter by branch if nodeId parameter is supplied
    if (isSpecificBranch && rawNodeId) {
      const findBranch = (nodes: NavPage[]): NavPage | null => {
        for (const n of nodes) {
          if (n.id === rawNodeId || n.slug === rawNodeId) return n;
          if (n.children && n.children.length > 0) {
            const match = findBranch(n.children);
            if (match) return match;
          }
        }
        return null;
      };

      const matchedBranch = findBranch(fullTree);
      if (matchedBranch) {
        resultTree = [matchedBranch];
        shouldCache = true;
      } else {
        // Do NOT cache unmatched arbitrary nodeId keys (prevents Redis OOM DoS)
        resultTree = fullTree;
        shouldCache = false;
      }
    }

    if (shouldCache) {
      await CacheService.set(cacheKey, resultTree, 300);
    }

    return NextResponse.json(
      {
        success: true,
        source: "database",
        tree: resultTree,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        },
      }
    );
  } catch (error) {
    console.error("Failed to fetch hierarchy tree API:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
