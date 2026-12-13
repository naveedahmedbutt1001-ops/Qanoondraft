-- 0005_heading_clause.sql — centred, bold heading blocks (court headings,
-- case titles). Must run in its own transaction before templates use it.
alter type public.clause_kind add value if not exists 'heading' after 'title';
