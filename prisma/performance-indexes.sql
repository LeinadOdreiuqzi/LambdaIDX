-- LambdaIDX Phase 2: PostgreSQL specialized indexes for 5k-50k+ pages
-- Safe to run repeatedly (idempotent).

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. Prefix-accelerated materialized path index for LIKE 'prefix%' subtree updates/deletes
CREATE INDEX IF NOT EXISTS "Page_path_pattern_idx"
  ON "Page" (path text_pattern_ops);

-- 2. Spanish Full-Text Search GIN index matching SearchService.searchWithDatabase
CREATE INDEX IF NOT EXISTS "Page_fts_spanish_gin_idx"
  ON "Page"
  USING GIN (
    to_tsvector(
      'spanish',
      coalesce(title, '') || ' ' || coalesce(excerpt, '') || ' ' || coalesce("searchVector", '')
    )
  );

-- 3. Trigram GIN indexes for fast ILIKE '%q%' substring matching on title and excerpt
CREATE INDEX IF NOT EXISTS "Page_title_trgm_idx"
  ON "Page" USING GIN (title gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "Page_excerpt_trgm_idx"
  ON "Page" USING GIN (excerpt gin_trgm_ops);
