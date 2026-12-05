# Supabase migrations

Apply SQL migrations in this directory to the Supabase project before deploying application changes that depend on them.

For `202610260001_add_chapter_content_blocks.sql`, run the migration in the Supabase SQL editor or through the Supabase CLI migration workflow. It adds a backward-compatible JSONB `chapters.content_blocks` column with an empty-array default. The Angular Preview and export queries now select that column, so the migration must be applied before those queries are used against the project database.

Existing chapter rows keep their current `content` text and display as ordinary paragraphs. New DOCX imports populate both `content` and `content_blocks`.