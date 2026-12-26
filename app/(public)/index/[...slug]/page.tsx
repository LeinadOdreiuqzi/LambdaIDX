import React, { Suspense, cache } from "react";
import { notFound } from "next/navigation";
import { PageService, renderTipTapToHtml } from "@/services/page-service";
import { ArticleView } from "@/components/features/content/article-view";
import { generateArticleJsonLd, generateBreadcrumbJsonLd, serializeJsonLd } from "@/lib/json-ld";
import { Metadata } from "next";

interface PageProps {
  params: Promise<{ slug: string[] }>;
}

export const revalidate = 300;

const getCachedPage = cache(async (slugKey: string) => {
  const segments = slugKey ? slugKey.split("/") : [];
  return PageService.getPageByNestedSlugs(segments);
});

const getCachedBreadcrumbs = cache(async (path: string, id: string) => {
  return PageService.getBreadcrumbs({ path, id });
});

const BASE_URL = (
  process.env.NEXT_PUBLIC_APP_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "https://lambdaidx.dpdns.org")
).replace(/\/+$/, "");

/**
 * Generate dynamic SEO metadata for each knowledge page (ISR-compatible: no searchParams).
 */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const slugKey = slug.join("/");
  const page = await getCachedPage(slugKey);

  if (!page) {
    return {
      title: "Página no encontrada",
    };
  }

  const breadcrumbs = await getCachedBreadcrumbs(page.path, page.id);
  const canonicalPath = breadcrumbs.at(-1)?.href || `/index/${slugKey}`;
  const pageUrl = page.canonicalUrl || `${BASE_URL}${canonicalPath}`;
  const seoTitle = page.metaTitle?.trim() || page.title;
  const seoDescription =
    page.metaDescription?.trim() ||
    page.excerpt?.trim() ||
    `Explora ${page.title} en LambdaIDX.`;

  const publishedSource = page.publishedAt || page.createdAt;
  const publishedTime = publishedSource ? new Date(publishedSource).toISOString() : undefined;
  const modifiedTime = page.updatedAt ? new Date(page.updatedAt).toISOString() : undefined;

  const ogImageUrl = `${BASE_URL}/api/og?title=${encodeURIComponent(
    seoTitle
  )}&excerpt=${encodeURIComponent(seoDescription)}&path=${encodeURIComponent(
    canonicalPath
  )}`;

  return {
    title: seoTitle,
    description: seoDescription,
    alternates: {
      canonical: pageUrl,
    },
    openGraph: {
      title: seoTitle,
      description: seoDescription,
      url: pageUrl,
      siteName: "LambdaIDX",
      type: "article",
      publishedTime,
      modifiedTime,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: seoTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: seoTitle,
      description: seoDescription,
      images: [ogImageUrl],
    },
  };
}

const INTERACTIVE_NODE_TYPES = new Set([
  "mermaid",
  "mermaidBlock",
  "math",
  "mathNode",
  "pageBreak",
]);

function hasInteractiveContent(node: unknown): boolean {
  if (!node || typeof node !== "object") return false;
  const n = node as { type?: unknown; content?: unknown[] };
  if (typeof n.type === "string" && INTERACTIVE_NODE_TYPES.has(n.type)) {
    return true;
  }
  if (Array.isArray(n.content)) {
    return n.content.some(hasInteractiveContent);
  }
  return false;
}

export default async function KnowledgePage({ params }: PageProps) {
  const { slug } = await params;
  const slugKey = slug.join("/");

  // Fetch page data
  const page = await getCachedPage(slugKey);

  if (!page) {
    notFound();
  }

  // Fetch breadcrumbs based on the page path (deduplicated with generateMetadata)
  const breadcrumbs = await getCachedBreadcrumbs(page.path, page.id);
  const canonicalPath = breadcrumbs.at(-1)?.href || `/index/${slugKey}`;
  const pageUrl = page.canonicalUrl || `${BASE_URL}${canonicalPath}`;
  const publishedSource = page.publishedAt || page.createdAt;
  const publishedTime = publishedSource ? new Date(publishedSource).toISOString() : undefined;
  const modifiedTime = page.updatedAt ? new Date(page.updatedAt).toISOString() : undefined;

  // Generate Schema.org JSON-LD Structured Data
  const articleJsonLd = generateArticleJsonLd({
    title: page.metaTitle?.trim() || page.title,
    description:
      page.metaDescription?.trim() ||
      page.excerpt?.trim() ||
      `Lectura e investigación de ${page.title} en LambdaIDX.`,
    url: pageUrl,
    baseUrl: BASE_URL,
    datePublished: publishedTime,
    dateModified: modifiedTime,
  });

  const breadcrumbJsonLd = generateBreadcrumbJsonLd(BASE_URL, breadcrumbs);

  const needsInteractiveJson = hasInteractiveContent(page.contentJson);

  return (
    <div className="animate-in fade-in duration-700">
      {/* Schema.org / JSON-LD Rich Snippets Scripts */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(articleJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }}
      />

      <Suspense fallback={<div className="min-h-screen animate-pulse bg-zinc-50/50 dark:bg-zinc-950/20" />}>
        <ArticleView
          title={page.title}
          content={renderTipTapToHtml(page.contentJson)}
          contentJson={needsInteractiveJson ? (page.contentJson as Record<string, unknown>) : undefined}
          breadcrumbs={breadcrumbs}
          relations={page.relations}
          tags={page.tags}
          resources={page.resources}
        />
      </Suspense>
    </div>
  );
}
