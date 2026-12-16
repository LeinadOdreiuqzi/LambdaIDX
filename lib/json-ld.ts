interface GenerateArticleJsonLdProps {
  title: string;
  description: string;
  url: string;
  baseUrl?: string;
  datePublished?: string;
  dateModified?: string;
  authorName?: string;
}

interface BreadcrumbItem {
  title: string;
  href: string;
}

const DEFAULT_BASE_URL =
  process.env.NEXT_PUBLIC_APP_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "https://lambdaidx.dpdns.org");

/**
 * Safely serializes JSON-LD for embedding inside <script type="application/ld+json">,
 * escaping `<` to prevent `</script>` breakout XSS.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function generateArticleJsonLd({
  title,
  description,
  url,
  baseUrl = DEFAULT_BASE_URL,
  datePublished,
  dateModified,
  authorName = "LambdaIDX Engineering",
}: GenerateArticleJsonLdProps) {
  const normalizedBaseUrl = baseUrl.replace(/\/+$/, "");

  return {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: title,
    description,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
    ...(datePublished ? { datePublished } : {}),
    ...(dateModified ? { dateModified } : {}),
    inLanguage: "es",
    author: {
      "@type": "Organization",
      name: authorName,
      url: normalizedBaseUrl,
    },
    publisher: {
      "@type": "Organization",
      name: "LambdaIDX",
      url: normalizedBaseUrl,
      logo: {
        "@type": "ImageObject",
        url: `${normalizedBaseUrl}/icon.svg`,
      },
    },
  };
}

export function generateBreadcrumbJsonLd(baseUrl: string, breadcrumbs: BreadcrumbItem[]) {
  const itemListElement = [
    {
      "@type": "ListItem",
      position: 1,
      name: "Inicio",
      item: baseUrl,
    },
    ...breadcrumbs.map((b, index) => ({
      "@type": "ListItem",
      position: index + 2,
      name: b.title,
      item: b.href.startsWith("http") ? b.href : `${baseUrl}${b.href.startsWith('/') ? b.href : `/${b.href}`}`,
    })),
  ];

  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement,
  };
}
