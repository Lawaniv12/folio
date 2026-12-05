import { Injectable, inject } from '@angular/core';
import * as mammoth from 'mammoth';
import { manuscriptBlockText, type ManuscriptContentBlock, type ManuscriptHeadingLevel, type ManuscriptTextRun } from './manuscript-content';
import { Storage as SupabaseStorage } from './storage';
import { Supabase } from './supabase';

export interface BookImportOptions {
    title?: string;
    authorName?: string;
    template?: string;
    uploadedSource?: {
        bucket: string;
        path: string;
        publicUrl: string;
    };
}

export type BookTemplate = 'novel' | 'business' | 'academic';

export interface ParsedChapter {
    position: number;
    title: string;
    content: string;
    content_blocks: ManuscriptContentBlock[];
    word_count: number;
}

export interface BookRecordInsert {
    user_id: string;
    title: string;
    author_name: string;
    status: 'draft';
    template: BookTemplate;
    total_words: number;
    source_file_url: string;
    source_format: 'docx';
}

export interface ChapterRecordInsert extends ParsedChapter {
    book_id: string;
}

export class BookImportError extends Error {
    constructor(message: string, options?: ErrorOptions) {
        super(message, options);
        this.name = 'BookImportError';
    }
}

interface ImportedBlock {
    block: ManuscriptContentBlock;
    text: string;
    tagName: string;
}

@Injectable({ providedIn: 'root' })
export class BookImportService {
    private readonly supabase = inject(Supabase);
    private readonly storage = inject(SupabaseStorage);
    private readonly manuscriptBucket = 'uploads';

    /** Extracts a DOCX manuscript, stores its source, and creates its book and chapter records. */
    async importDocx(file: File, options: BookImportOptions = {}): Promise<string> {
        this.validateDocx(file);

        let uploadedPath: string | null = options.uploadedSource?.path ?? null;
        let uploadedBucket = options.uploadedSource?.bucket ?? this.manuscriptBucket;
        let createdBookId: string | null = null;

        try {
            const user = await this.supabase.getCurrentUser();
            if (!user) {
                throw new BookImportError('Sign in before importing a manuscript.');
            }
            if (!user.id.trim()) {
                throw new BookImportError('The authenticated account does not have a valid user ID. Sign in again and retry.');
            }

            const arrayBuffer = await file.arrayBuffer();
            const converted = await mammoth.convertToHtml({ arrayBuffer }, {
                styleMap: [
                    'p[style-name="Heading 1"] => h1:fresh',
                    'p[style-name="Heading 2"] => h2:fresh',
                    'p[style-name="Heading 3"] => h3:fresh',
                    'p[style-name="Heading 4"] => h4:fresh',
                    'p[style-name="Heading 5"] => h5:fresh',
                ],
                includeDefaultStyleMap: true,
            });
            const sourceBlocks = this.readHtmlBlocks(converted.value);
            if (sourceBlocks.length === 0) {
                throw new BookImportError('This DOCX file does not contain readable text.');
            }

            const parsed = this.parseStructuredManuscript(sourceBlocks, file.name);
            if (!parsed.chapters.some((chapter) => chapter.content.trim())) {
                throw new BookImportError('No chapter text could be found in this DOCX file.');
            }
            const authorName = this.resolveAuthorName(options.authorName, user.user_metadata, user.email);
            if (!options.uploadedSource) {
                const safeFileName = this.safeFileName(file.name);
                uploadedPath = `${user.id}/${crypto.randomUUID()}-${safeFileName}`;
                uploadedBucket = this.manuscriptBucket;
                await this.storage.uploadFile(this.manuscriptBucket, uploadedPath, file);
            }
            const sourceFileUrl = options.uploadedSource?.publicUrl
                ?? this.storage.getPublicUrl(uploadedBucket, uploadedPath as string);
            const template = this.resolveTemplate(options.template);

            const bookRecord: BookRecordInsert = {
                user_id: user.id,
                title: options.title?.trim() || parsed.title,
                author_name: authorName,
                status: 'draft',
                template,
                total_words: parsed.totalWords,
                source_file_url: sourceFileUrl,
                source_format: 'docx',
            };
            const session = await this.supabase.getSession();

            console.group('BOOK IMPORT DEBUG');

            console.log('Authenticated User:', user);
            console.log('Authenticated User ID:', user.id);

            console.log('Session:', session);

            console.log('Book Record Payload:');
            console.log(JSON.stringify(bookRecord, null, 2));

            console.log('Payload user_id:', bookRecord.user_id);

            console.log(
                'user_id matches auth user:',
                bookRecord.user_id === user.id
            );

            console.groupEnd();
            const { data: book, error: bookError } = await this.supabase.client
                .from('books')
                .insert(bookRecord)
                .select('id')
                .single();
            if (bookError) {
                console.group('BOOK INSERT ERROR');

                console.error('Code:', bookError.code);
                console.error('Message:', bookError.message);
                console.error('Details:', bookError.details);
                console.error('Hint:', bookError.hint);

                console.log('Current User:', user);
                console.log('Book Record:', bookRecord);

                console.groupEnd();

                throw bookError;
            }

            if (typeof book.id !== 'string' || !book.id) {
                throw new BookImportError('The books table did not return the new book ID.');
            }

            const bookId = book.id;
            createdBookId = bookId;
            const chapterRecords: ChapterRecordInsert[] = parsed.chapters.map((chapter) => ({
                ...chapter,
                book_id: bookId,
            }));
            const { error: chaptersError } = await this.supabase.client.from('chapters').insert(chapterRecords);
            if (chaptersError) throw chaptersError;

            return createdBookId;
        } catch (error: unknown) {
            const cleanupErrors = await this.rollback(createdBookId, uploadedPath, uploadedBucket);
            const details = this.errorMessage(error);
            const cleanupMessage = cleanupErrors.length > 0
                ? ` Cleanup also failed: ${cleanupErrors.map((cleanupError) => this.errorMessage(cleanupError)).join('; ')}`
                : '';

            if (error instanceof BookImportError && cleanupErrors.length === 0) throw error;
            throw new BookImportError(`Unable to import the DOCX manuscript: ${details}.${cleanupMessage}`, { cause: error });
        }
    }

    private resolveTemplate(template: string | undefined): BookTemplate {
        if (!template?.trim()) return 'novel';
        const normalizedTemplate = template.trim().toLowerCase();
        if (normalizedTemplate === 'novel' || normalizedTemplate === 'business' || normalizedTemplate === 'academic') {
            return normalizedTemplate;
        }
        throw new BookImportError('Choose a supported template: novel, business, or academic.');
    }

    private validateDocx(file: File): void {
        if (!(file instanceof File)) {
            throw new BookImportError('Choose a DOCX file to import.');
        }
        if (!file.name.toLowerCase().endsWith('.docx')) {
            throw new BookImportError('Only Microsoft Word DOCX files are supported.');
        }
        if (file.size === 0) {
            throw new BookImportError('The selected DOCX file is empty.');
        }
    }

    private readHtmlBlocks(html: string): ImportedBlock[] {
        const parsed = new DOMParser().parseFromString(html, 'text/html');
        const blocks: ImportedBlock[] = [];
        const visit = (node: Node, ordered = false): void => {
            if (node.nodeType !== Node.ELEMENT_NODE) return;
            const element = node as HTMLElement;
            const tagName = element.tagName.toLowerCase();
            if (/^(p|h1|h2|h3|h4|h5)$/.test(tagName)) {
                const runs = this.readInlineRuns(element);
                const text = runs.map((run) => run.text).join('').trim();
                if (!text) return;
                const block: ManuscriptContentBlock = tagName.startsWith('h')
                    ? { type: 'heading', level: Math.min(5, Math.max(1, Number(tagName.slice(1)))) as ManuscriptHeadingLevel, runs }
                    : { type: 'paragraph', runs };
                blocks.push({ block, text, tagName });
                return;
            }
            if (tagName === 'li') {
                const runs = this.readInlineRuns(element);
                const text = runs.map((run) => run.text).join('').trim();
                if (text) blocks.push({ block: { type: 'list-item', runs, ordered }, text, tagName });
                return;
            }
            if (tagName === 'ol' || tagName === 'ul') {
                for (const child of Array.from(element.children)) visit(child, tagName === 'ol');
                return;
            }
            for (const child of Array.from(element.childNodes)) visit(child, ordered);
        };
        for (const child of Array.from(parsed.body.childNodes)) visit(child);
        return blocks;
    }

    private readInlineRuns(element: HTMLElement): ManuscriptTextRun[] {
        const runs: ManuscriptTextRun[] = [];
        const append = (text: string, bold: boolean, italic: boolean): void => {
            if (!text) return;
            const previous = runs[runs.length - 1];
            if (previous && Boolean(previous.bold) === bold && Boolean(previous.italic) === italic) previous.text += text;
            else runs.push({ text, ...(bold ? { bold: true } : {}), ...(italic ? { italic: true } : {}) });
        };
        const visit = (node: Node, bold: boolean, italic: boolean): void => {
            if (node.nodeType === Node.TEXT_NODE) {
                append(node.textContent ?? '', bold, italic);
                return;
            }
            if (node.nodeType !== Node.ELEMENT_NODE) return;
            const child = node as HTMLElement;
            const tagName = child.tagName.toLowerCase();
            if (tagName === 'br') {
                append(' ', bold, italic);
                return;
            }
            for (const nested of Array.from(child.childNodes)) {
                visit(nested, bold || tagName === 'strong' || tagName === 'b', italic || tagName === 'em' || tagName === 'i');
            }
        };
        for (const child of Array.from(element.childNodes)) visit(child, false, false);
        if (runs.length) {
            runs[0].text = runs[0].text.replace(/^\s+/, '');
            runs[runs.length - 1].text = runs[runs.length - 1].text.replace(/\s+$/, '');
        }
        return runs.filter((run) => run.text.length > 0);
    }

    private parseStructuredManuscript(sourceBlocks: ImportedBlock[], fileName: string): { title: string; chapters: ParsedChapter[]; totalWords: number } {
        const chapterMarkers = sourceBlocks
            .map((item, index) => ({ index, title: this.getChapterHeading(item.text) ?? (item.tagName === 'h1' ? item.text : null) }))
            .filter((item): item is { index: number; title: string } => item.title !== null);
        const markerIndexes = new Set(chapterMarkers.map((marker) => marker.index));
        const titleIndex = sourceBlocks.findIndex((item, index) => item.text.length > 0 && !markerIndexes.has(index));
        const title = titleIndex >= 0
            ? sourceBlocks[titleIndex].text
            : fileName.replace(/\.docx$/i, '').replace(/[_-]+/g, ' ').trim() || 'Untitled manuscript';
        let chapters: ParsedChapter[];

        if (chapterMarkers.length > 0) {
            chapters = chapterMarkers.map((marker, index) => {
                const endIndex = chapterMarkers[index + 1]?.index ?? sourceBlocks.length;
                const following = sourceBlocks.slice(marker.index + 1, endIndex);
                let chapterTitle = marker.title;
                let contentBlocks = following;
                if (/^(chapter|chap\.?|part)\s+[\wivxlcdm-]+$/i.test(chapterTitle)) {
                    const nextHeading = following.find((item) => item.block.type === 'heading' && this.isLikelyHeadingTitle(item.text));
                    if (nextHeading) {
                        chapterTitle = nextHeading.text;
                        contentBlocks = following.filter((item) => item !== nextHeading);
                    }
                }
                contentBlocks = contentBlocks.filter((item) => item !== sourceBlocks[titleIndex]);
                return this.makeParsedChapter(index + 1, chapterTitle, contentBlocks.map((item) => item.block));
            });
        } else {
            const contentBlocks = sourceBlocks.filter((_item, index) => index !== titleIndex).map((item) => item.block);
            chapters = [this.makeParsedChapter(1, 'Chapter 1', contentBlocks)];
        }

        const nonEmpty = chapters.filter((chapter) => chapter.content.trim());
        return {
            title,
            chapters: nonEmpty.map((chapter, index) => ({ ...chapter, position: index + 1 })),
            totalWords: nonEmpty.reduce((total, chapter) => total + chapter.word_count, 0),
        };
    }

    private makeParsedChapter(position: number, title: string, contentBlocks: ManuscriptContentBlock[]): ParsedChapter {
        const content = contentBlocks.map(manuscriptBlockText).join('\n\n').trim();
        return {
            position,
            title,
            content,
            content_blocks: contentBlocks,
            word_count: this.countWords(content),
        };
    }

    private getChapterHeading(line: string): string | null {
        const trimmed = line.trim();
        if (!trimmed) return null;

        const numberedHeading = trimmed.match(/^(chapter|chap\.?)\s+([\w-]+)(?:\s*[:.\-–—]\s*|\s+)?(.*)$/i);
        if (numberedHeading) {
            const suffix = numberedHeading[3]?.trim();
            return suffix ? `${numberedHeading[1].replace(/\.$/, '')} ${numberedHeading[2]}: ${suffix}` : `${numberedHeading[1].replace(/\.$/, '')} ${numberedHeading[2]}`;
        }

        const partHeading = trimmed.match(/^part\s+([\w-]+)(?:\s*[:.\-–—]\s*|\s+)?(.*)$/i);
        if (partHeading) {
            const suffix = partHeading[2]?.trim();
            return suffix ? `Part ${partHeading[1]}: ${suffix}` : `Part ${partHeading[1]}`;
        }

        if (/^(prologue|epilogue|preface|introduction|afterword|acknowledgements?|appendix(?:\s+[\w-]+)?)$/i.test(trimmed)) {
            return trimmed;
        }
        return null;
    }

    private isLikelyHeadingTitle(line: string): boolean {
        return line.length <= 100 && line.split(/\s+/).length <= 14 && !/[.!?]$/.test(line);
    }

    private countWords(text: string): number {
        return text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)?.length ?? 0;
    }

    private resolveAuthorName(authorName: string | undefined, metadata: Record<string, unknown>, email: string | undefined): string {
        const providedName = authorName?.trim();
        if (providedName) return providedName;

        for (const key of ['author_name', 'display_name', 'full_name', 'name']) {
            const value = metadata[key];
            if (typeof value === 'string' && value.trim()) return value.trim();
        }
        if (email) return email;
        throw new BookImportError('Add an author name to the import options or your account profile.');
    }

    private safeFileName(fileName: string): string {
        return fileName
            .replace(/[^\p{L}\p{N}._-]+/gu, '-')
            .replace(/^-+|-+$/g, '') || 'manuscript.docx';
    }

    private async rollback(bookId: string | null, uploadedPath: string | null, bucket: string): Promise<unknown[]> {
        const cleanupErrors: unknown[] = [];
        if (bookId) {
            const { error } = await this.supabase.client.from('books').delete().eq('id', bookId);
            if (error) cleanupErrors.push(error);
        }
        if (uploadedPath) {
            try {
                await this.storage.deleteFile(bucket, uploadedPath);
            } catch (error: unknown) {
                cleanupErrors.push(error);
            }
        }
        return cleanupErrors;
    }

    private errorMessage(error: unknown): string {
        if (error instanceof Error) return error.message;
        return typeof error === 'string' ? error : 'An unexpected error occurred';
    }
}
