-- Preserve DOCX paragraph semantics without changing the legacy plain-text chapter content.
ALTER TABLE public.chapters
ADD COLUMN IF NOT EXISTS content_blocks jsonb NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.chapters.content_blocks IS
'Ordered DOCX content blocks (paragraphs, subtopic heading levels, list items, and inline emphasis). Empty array means render legacy content as plain paragraphs.';
