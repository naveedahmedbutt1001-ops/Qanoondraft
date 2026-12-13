#!/usr/bin/env bash
# Run migrations + database tests against a throwaway database.
# Usage: PGHOST=/tmp PGPORT=5544 PGUSER=postgres bash supabase/tests/run.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT/supabase"
DB=${TEST_DB:-qd_test}
P="psql -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "drop database if exists $DB" -c "create database $DB"
$P -d "$DB" -f tests/supabase_stub.sql
for f in migrations/*.sql; do $P -d "$DB" -f "$f"; done
$P -d "$DB" -f tests/rls_test.sql
$P -d "$DB" -f tests/billing_test.sql
# Builder/workflow tests use the engine's sample definition (exported as JSON)
DEF=$(cd "$ROOT" && node --import tsx scripts/export-sample-definition.ts)
$P -d "$DB" -v def="$DEF" -f tests/app_rpcs_test.sql
$P -d "$DB" -v def="$DEF" -f tests/lawyer_mode_test.sql
psql -At -d "$DB" -c "select public.get_template_definition(id) from public.template_versions where version_number = 3" \
  | (cd "$ROOT" && node --import tsx scripts/check-definition-roundtrip.ts)

# Catalogue + drafted template library load cleanly into a fresh database
DB2=${DB}_lib
$P -d postgres -c "drop database if exists $DB2" -c "create database $DB2"
$P -d "$DB2" -f tests/supabase_stub.sql
for f in migrations/*.sql; do $P -d "$DB2" -f "$f"; done
$P -d "$DB2" -f seed.sql
$P -d "$DB2" -f seed_templates.sql >/dev/null
$P -d "$DB2" -f seed_templates.sql >/dev/null   # idempotent second run
PUB=$(psql -At -d "$DB2" -c "select count(*) from legal_documents where publication_status = 'published'")
VERS=$(psql -At -d "$DB2" -c "select count(*) from template_versions")
echo "Library: $PUB documents published, $VERS versions after two loads"
[ "$PUB" -ge 20 ] && [ "$PUB" = "$VERS" ] || { echo "FAIL library load"; exit 1; }
psql -At -d "$DB2" -c "select json_agg(public.get_template_definition_v2(t.published_version_id)) from document_templates t" \
  | (cd "$ROOT" && node --import tsx scripts/check-library-roundtrip.ts)
$P -d "$DB2" -f tests/plans_ai_test.sql
$P -d "$DB2" -f tests/choose_plan_test.sql
$P -d "$DB2" -f tests/paid_review_test.sql
echo "All database tests passed."
