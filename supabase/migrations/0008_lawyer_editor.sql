-- 0008: lawyer review editor.
-- The user's lawyer (no account, secret link) can edit wording, highlight and
-- comment, then Approve or Request revision. Wording changes are applied to the
-- user's document as a new revision; the original files are kept so the user
-- can restore them. All writes go through the server (service role) after the
-- link token has been checked.

-- Optional phone number for the lawyer, and the lawyer's autosaved work in progress.
alter table public.document_review_links add column if not exists lawyer_phone text
  check (lawyer_phone is null or lawyer_phone ~ '^[+0-9 ()-]{7,20}$');
alter table public.document_review_links add column if not exists work jsonb;
alter table public.document_review_links add column if not exists work_saved_at timestamptz;
alter table public.document_review_links drop constraint if exists review_work_size;
alter table public.document_review_links add constraint review_work_size
  check (work is null or pg_column_size(work) < 600000) not valid;

-- What the lawyer submitted: wording changes and side comments.
alter table public.document_lawyer_reviews add column if not exists edits jsonb not null default '[]'::jsonb;
alter table public.document_lawyer_reviews add column if not exists annotations jsonb not null default '[]'::jsonb;
alter table public.document_lawyer_reviews add column if not exists applied_revision integer;
alter table public.document_lawyer_reviews add column if not exists revised_blocks jsonb;   -- the wording the lawyer produced
alter table public.document_lawyer_reviews add column if not exists lawyer_phone text;
-- A revision request must say something: general notes, a comment or a wording change.
alter table public.document_lawyer_reviews drop constraint if exists changes_need_comments;
alter table public.document_lawyer_reviews add constraint changes_need_comments check (
  decision = 'approved'
  or char_length(coalesce(comments, '')) >= 5
  or jsonb_array_length(edits) > 0
  or jsonb_array_length(annotations) > 0);
alter table public.document_lawyer_reviews drop constraint if exists review_payload_shape;
alter table public.document_lawyer_reviews add constraint review_payload_shape check (
  jsonb_typeof(edits) = 'array' and jsonb_typeof(annotations) = 'array'
  and jsonb_array_length(edits) <= 400 and jsonb_array_length(annotations) <= 300);

-- The document's current wording when it differs from the generated text,
-- plus the original files so the user can go back.
alter table public.generated_documents add column if not exists content_blocks jsonb;
alter table public.generated_documents add column if not exists revision integer not null default 0;
alter table public.generated_documents add column if not exists revised_at timestamptz;
alter table public.generated_documents add column if not exists revised_by_review uuid references public.document_lawyer_reviews(id) on delete set null;
alter table public.generated_documents add column if not exists original_storage_path_pdf text;
alter table public.generated_documents add column if not exists original_storage_path_docx text;
alter table public.generated_documents drop constraint if exists content_blocks_shape;
alter table public.generated_documents add constraint content_blocks_shape
  check (content_blocks is null or (jsonb_typeof(content_blocks) = 'array' and jsonb_array_length(content_blocks) <= 600)) not valid;

-- Users still cannot write these columns themselves (only title / deleted_at, see 0001).
revoke update on public.generated_documents from authenticated;
grant update (deleted_at, title) on public.generated_documents to authenticated;
