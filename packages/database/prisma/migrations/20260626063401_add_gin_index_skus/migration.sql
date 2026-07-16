-- Enable btree_gin extension for combined index support
CREATE EXTENSION IF NOT EXISTS btree_gin;

-- GIN index on jsonb sourceMapping for fast path queries
CREATE INDEX IF NOT EXISTS idx_skus_source_mapping 
ON skus 
USING gin ("sourceMapping");

-- Composite index for the fallback internalSKU lookup
CREATE INDEX IF NOT EXISTS idx_skus_org_internal_sku
ON skus ("organizationId", "internalSKU");
