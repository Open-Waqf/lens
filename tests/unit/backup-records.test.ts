import {describe, expect, it} from 'vitest';
import {checkBackupRecords} from '../../src/lib/backup-records';
import type {DocRecord, PageRecord} from '../../src/domain/types';

const doc = (over: Partial<DocRecord> = {}) => ({id: 'd1', title: 'A', folder: null, tags: [], createdAt: 1, updatedAt: 1, pageIds: ['p1'], ...over}) as DocRecord;
const page = (over: Partial<PageRecord> = {}) => ({id: 'p1', docId: 'd1', imagePath: 'docs/d1/pages/p1.jpg', thumbPath: 'docs/d1/thumbs/p1.jpg', width: 1, height: 1, rotation: 0, createdAt: 1, ...over}) as PageRecord;

// The app later reads and deletes the files these paths name (Dec 2026 deep dive, S5).
describe('checkBackupRecords', () => {
    it('leaves the records of a normal backup as they are', () => {
        const d = doc({pdfPath: 'docs/d1/exports/a.pdf'}), p = page();
        expect(checkBackupRecords([d], [p])).toEqual({docs: [d], pages: [p]});
    });

    it.each(['../../databases/x', '/docs/d1/thumbs/p1.jpg', 'shared/x.jpg', 'docs/../x', 'docs\\x'])('replaces a bad thumbnail path with the page image: %s', (thumbPath) => {
        expect(checkBackupRecords([doc()], [page({thumbPath})])!.pages[0].thumbPath).toBe('docs/d1/pages/p1.jpg');
    });

    it('drops a bad PDF path and keeps the document', () => {
        const out = checkBackupRecords([doc({pdfPath: '../secret'})], [page()])!;
        expect(out.docs[0].pdfPath).toBeUndefined();
        expect(out.docs[0].title).toBe('A');
    });

    it.each(['../x', 'a/b', '..', '', 'a\\b'])('refuses ids that would change a file path: "%s"', (id) => {
        expect(checkBackupRecords([doc({id})], [])).toBeNull();
        expect(checkBackupRecords([doc()], [page({id})])).toBeNull();
        expect(checkBackupRecords([doc()], [page({docId: id})])).toBeNull();
    });
});
