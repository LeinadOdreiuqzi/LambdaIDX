import { PageStatus } from "@prisma/client";
import prisma from "@/lib/prisma";
import {
  getPagesSearchIndex,
  isMeilisearchConfigured,
  PAGE_SEARCH_INDEX,
} from "@/lib/meilisearch";
import { getRedisClient } from "@/lib/redis";

interface TipTapNode {
  text?: string;
  content?: TipTapNode[];
}

export interface SearchDocument {
  id: string;
  title: string;
  slug: string;
  path: string;
  excerpt: string;
  content: string;
  depth: number;
  updatedAt: string;
  publishedAt: string | null;
}

export interface SearchResult {
  hits: SearchDocument[];
  query: string;
  limit: number;
  estimatedTotalHits: number;
  processingTimeMs: number;
  source: "meilisearch" | "database";
  cached: boolean;
}

const SEARCH_CACHE_VERSION_KEY = "search:pages:version";
const DEFAULT_SEARCH_LIMIT = 10;
const DEFAULT_CACHE_TTL_SECONDS = 300;

export class SearchService {
  static async searchPages(rawQuery: string, rawLimit?: number): Promise<SearchResult> {
    const query = rawQuery.trim();
    const limit = normalizeLimit(rawLimit);

    if (!query) {
      return {
        hits: [],
        query,
        limit,
        estimatedTotalHits: 0,
        processingTimeMs: 0,
        source: "database",
        cached: false,
      };
    }

    const cacheVersion = await this.getCacheVersion();
    const cacheKey = `search:pages:v${cacheVersion}:${query.toLowerCase()}:${limit}`;
    const redis = await getRedisClient();

    if (redis) {
      const cached = await redis.get(cacheKey);
      if (cached) {
        return {
          ...(JSON.parse(cached) as Omit<SearchResult, "cached">),
          cached: true,
        };
      }
    }

    const searchResult = isMeilisearchConfigured()
      ? await this.searchWithMeilisearch(query, limit)
      : await this.searchWithDatabase(query, limit);

    if (redis) {
      await redis.set(
        cacheKey,
        JSON.stringify({
          ...searchResult,
          cached: false,
        }),
        "EX",
        getCacheTtlSeconds()
      );
    }

    // Inyección de logs desacoplada en segundo plano (non-blocking fire-and-forget)
    void this.logSearch(query, searchResult.estimatedTotalHits).catch((err) => {
      console.warn("Background search logging failed:", err);
    });

    return searchResult;
  }

  static async reindexPublishedPages() {
    const index = getPagesSearchIndex();

    if (!index) {
      throw new Error("Meilisearch is not configured. Set MEILISEARCH_HOST first.");
    }

    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is required to reindex published pages.");
    }

    await index.updateSearchableAttributes(["title", "excerpt", "content"]).waitTask();
    await index.updateDisplayedAttributes([
      "id",
      "title",
      "slug",
      "path",
      "excerpt",
      "depth",
      "updatedAt",
      "publishedAt",
    ]).waitTask();
    await index.updateFilterableAttributes(["depth"]).waitTask();
    await index.updateSortableAttributes(["updatedAt", "publishedAt", "depth"]).waitTask();

    const BATCH_SIZE = 500;
    let cursorId: string | undefined;
    let indexedCount = 0;

    while (true) {
      const batch = await prisma.page.findMany({
        where: { status: PageStatus.PUBLISHED },
        select: {
          id: true,
          title: true,
          slug: true,
          path: true,
          excerpt: true,
          searchVector: true,
          contentJson: true,
          depth: true,
          updatedAt: true,
          publishedAt: true,
        },
        orderBy: { id: "asc" },
        take: BATCH_SIZE,
        ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
      });

      if (batch.length === 0) break;

      const documents = batch.map((page) => this.toSearchDocument(page));
      await index.addDocuments(documents, { primaryKey: "id" });

      indexedCount += batch.length;
      cursorId = batch[batch.length - 1].id;

      if (batch.length < BATCH_SIZE) break;
    }

    const cacheVersion = await this.bumpCacheVersion();

    return {
      index: PAGE_SEARCH_INDEX,
      indexedCount,
      cacheVersion,
    };
  }

  /**
   * Incrementally upserts or removes a single page in Meilisearch and bumps search cache version.
   */
  static async syncPage(page: {
    id: string;
    title: string;
    slug: string;
    path: string;
    excerpt?: string | null;
    searchVector?: string | null;
    contentJson?: unknown;
    depth?: number;
    status?: string;
    updatedAt?: Date;
    publishedAt?: Date | null;
  }): Promise<void> {
    try {
      const index = getPagesSearchIndex();
      if (index) {
        if (page.status === PageStatus.PUBLISHED) {
          const doc = this.toSearchDocument({
            id: page.id,
            title: page.title,
            slug: page.slug,
            path: page.path,
            excerpt: page.excerpt ?? null,
            searchVector: page.searchVector ?? null,
            contentJson: page.contentJson,
            depth: page.depth ?? 0,
            updatedAt: page.updatedAt ?? new Date(),
            publishedAt: page.publishedAt ?? null,
          });
          await index.addDocuments([doc], { primaryKey: "id" });
        } else {
          await index.deleteDocument(page.id);
        }
      }
      await this.bumpCacheVersion();
    } catch (error) {
      console.warn(`SearchService.syncPage warning for [${page.id}]:`, error);
    }
  }

  /**
   * Removes a deleted page from Meilisearch and bumps search cache version.
   */
  static async removePage(pageId: string): Promise<void> {
    try {
      const index = getPagesSearchIndex();
      if (index) {
        await index.deleteDocument(pageId);
      }
      await this.bumpCacheVersion();
    } catch (error) {
      console.warn(`SearchService.removePage warning for [${pageId}]:`, error);
    }
  }

  private static async searchWithMeilisearch(query: string, limit: number): Promise<SearchResult> {
    const index = getPagesSearchIndex();

    if (!index) {
      return this.searchWithDatabase(query, limit);
    }

    const startedAt = Date.now();
    const response = await index.search<SearchDocument>(query, {
      limit,
      attributesToHighlight: ["title", "excerpt"],
    });

    return {
      hits: response.hits,
      query,
      limit,
      estimatedTotalHits: response.estimatedTotalHits ?? response.hits.length,
      processingTimeMs: response.processingTimeMs ?? Date.now() - startedAt,
      source: "meilisearch",
      cached: false,
    };
  }

  private static async searchWithDatabase(query: string, limit: number): Promise<SearchResult> {
    const startedAt = Date.now();

    if (!process.env.DATABASE_URL) {
      return {
        hits: [],
        query,
        limit,
        estimatedTotalHits: 0,
        processingTimeMs: Date.now() - startedAt,
        source: "database",
        cached: false,
      };
    }

    try {
      const cleanQuery = query.trim();
      const prefixQuery = `${cleanQuery}%`;
      const containsQuery = `%${cleanQuery}%`;

      // High-performance PostgreSQL Full-Text Search (no heavy contentJson fetched)
      const rawPages = await prisma.$queryRaw<
        Array<{
          id: string;
          title: string;
          slug: string;
          path: string;
          excerpt: string | null;
          depth: number;
          updatedAt: Date;
          publishedAt: Date | null;
        }>
      >`
        SELECT id, title, slug, path, excerpt, depth, "updatedAt", "publishedAt",
               ts_rank_cd(
                 to_tsvector('spanish', coalesce(title, '') || ' ' || coalesce(excerpt, '') || ' ' || coalesce("searchVector", '')),
                 websearch_to_tsquery('spanish', ${cleanQuery})
               ) AS rank
        FROM "Page"
        WHERE status = 'PUBLISHED'
          AND (
            to_tsvector('spanish', coalesce(title, '') || ' ' || coalesce(excerpt, '') || ' ' || coalesce("searchVector", '')) @@ websearch_to_tsquery('spanish', ${cleanQuery})
            OR title ILIKE ${containsQuery}
            OR excerpt ILIKE ${containsQuery}
          )
        ORDER BY
          CASE 
            WHEN title ILIKE ${prefixQuery} THEN 0
            WHEN title ILIKE ${containsQuery} THEN 1
            ELSE 2
          END,
          rank DESC,
          depth ASC,
          "updatedAt" DESC
        LIMIT ${limit}
      `;

      const hits = rawPages.map((page) => this.toSearchDocument(page));

      return {
        hits,
        query,
        limit,
        estimatedTotalHits: hits.length,
        processingTimeMs: Date.now() - startedAt,
        source: "database",
        cached: false,
      };
    } catch (error) {
      console.warn("Optimized DB search failed, falling back to standard OR query:", error);

      const pages = await prisma.page.findMany({
        where: {
          status: PageStatus.PUBLISHED,
          OR: [
            { title: { contains: query, mode: "insensitive" } },
            { excerpt: { contains: query, mode: "insensitive" } },
          ],
        },
        select: {
          id: true,
          title: true,
          slug: true,
          path: true,
          excerpt: true,
          depth: true,
          updatedAt: true,
          publishedAt: true,
        },
        orderBy: [{ depth: "asc" }, { updatedAt: "desc" }],
        take: limit,
      });

      const hits = pages.map((page) => this.toSearchDocument(page));

      return {
        hits,
        query,
        limit,
        estimatedTotalHits: hits.length,
        processingTimeMs: Date.now() - startedAt,
        source: "database",
        cached: false,
      };
    }
  }

  private static toSearchDocument(page: {
    id: string;
    title: string;
    slug: string;
    path: string;
    excerpt: string | null;
    searchVector?: string | null;
    contentJson?: unknown;
    depth: number;
    updatedAt: Date;
    publishedAt: Date | null;
  }): SearchDocument {
    return {
      id: page.id,
      title: page.title,
      slug: page.slug,
      path: page.path,
      excerpt: page.excerpt || "",
      content: page.searchVector || (page.contentJson ? extractPlainText(page.contentJson) : ""),
      depth: page.depth,
      updatedAt: page.updatedAt.toISOString(),
      publishedAt: page.publishedAt?.toISOString() ?? null,
    };
  }

  private static async getCacheVersion() {
    const redis = await getRedisClient();

    if (!redis) {
      return "1";
    }

    const currentVersion = await redis.get(SEARCH_CACHE_VERSION_KEY);
    if (currentVersion) {
      return currentVersion;
    }

    await redis.set(SEARCH_CACHE_VERSION_KEY, "1");
    return "1";
  }

  static async bumpCacheVersion() {
    const redis = await getRedisClient();

    if (!redis) {
      return "1";
    }

    const nextVersion = await redis.incr(SEARCH_CACHE_VERSION_KEY);
    return String(nextVersion);
  }

  private static async logSearch(query: string, results: number) {
    if (!process.env.DATABASE_URL) {
      return;
    }

    try {
      await prisma.searchLog.create({
        data: {
          query,
          results,
        },
      });
    } catch (error) {
      console.warn("Search log insert failed:", error);
    }
  }
}

function normalizeLimit(limit?: number) {
  if (!limit || Number.isNaN(limit)) {
    return DEFAULT_SEARCH_LIMIT;
  }

  return Math.min(Math.max(limit, 1), 50);
}

function getCacheTtlSeconds() {
  const ttl = Number(process.env.SEARCH_CACHE_TTL_SECONDS);

  if (Number.isNaN(ttl) || ttl <= 0) {
    return DEFAULT_CACHE_TTL_SECONDS;
  }

  return ttl;
}

function extractPlainText(contentJson: unknown): string {
  if (!contentJson || typeof contentJson !== "object") {
    return "";
  }

  const text = walkContentTree(contentJson as TipTapNode).trim();
  return text.replace(/\s+/g, " ");
}

function walkContentTree(node: TipTapNode): string {
  const ownText = node.text || "";
  const childrenText = (node.content || []).map(walkContentTree).join(" ");
  return `${ownText} ${childrenText}`.trim();
}
