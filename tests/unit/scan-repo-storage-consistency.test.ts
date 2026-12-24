import {beforeEach, describe, expect, it, vi} from 'vitest';

type Doc = { id: string; pageIds: string[]; updatedAt: number; pdfPath?: string | null; correctedOcrText?: string; searchIndex?: string };
type Page = { id: string; docId: string; imagePath: string; thumbPath: string; words?: Array<{ text: string }> };

const state = vi.hoisted(() => ({
    docs: new Map<string, Doc>(),
    pages: new Map<string, Page>(),
    deleteShouldFail: false,
    deletedPaths: [] as string[],
}));

vi.mock('../../src/services/settings', () => ({
    settings: {
        get: vi.fn(async () => ({enableOcr: true, ocrLang: 'ara+eng'})),
    }
}));

vi.mock('../../src/services/ocr-queue', () => ({
    ocrQueue: {
        addJob: vi.fn(),
        completeJob: vi.fn(),
    }
}));

vi.mock('../../src/services/filestore', () => ({
    getFileStore: () => ({
        del: vi.fn(async (path: string) => {
            if (state.deleteShouldFail) throw new Error(`fail ${path}`);
            state.deletedPaths.push(path);
        }),
        put: vi.fn(),
        get: vi.fn(async (path: string) => new TextEncoder().encode(path)),
    }),
}));

vi.mock('../../src/services/db', () => {
    const pagesWhere = (docId: string) => ({
        toArray: vi.fn(async () => Array.from(state.pages.values()).filter(p => p.docId === docId)),
        delete: vi.fn(async () => {
            for (const [id, page] of state.pages.entries()) {
                if (page.docId === docId) state.pages.delete(id);
            }
        }),
        modify: vi.fn(async (_patch: unknown) => undefined),
    });

    return {
        db: {
            transaction: vi.fn(async (...args: unknown[]) => {
                const cb = args[args.length - 1] as () => Promise<void>;
                await cb();
            }),
            docs: {
                get: vi.fn(async (id: string) => state.docs.get(id)),
                put: vi.fn(async (doc: Doc) => state.docs.set(doc.id, doc)),
                update: vi.fn(async (id: string, patch: Partial<Doc>) => {
                    const doc = state.docs.get(id);
                    if (!doc) return 0;
                    state.docs.set(id, {...doc, ...patch});
                    return 1;
                }),
                delete: vi.fn(async (id: string) => state.docs.delete(id)),
            },
            pages: {
                get: vi.fn(async (id: string) => state.pages.get(id)),
                bulkGet: vi.fn(async (ids: string[]) => ids.map(id => state.pages.get(id))),
                delete: vi.fn(async (id: string) => state.pages.delete(id)),
                where: vi.fn((key: string) => ({
                    equals: vi.fn((value: string) => {
                        if (key !== 'docId') throw new Error(`Unexpected where key: ${key}`);
                        return pagesWhere(value);
                    })
                }))
            }
        }
    };
});

import {ScanRepo} from '../../src/pages/scan/scan-repo';

// When a file cannot be deleted, the document or page still leaves the library and nothing
// throws. The file left behind is an orphan: the storage check at every start removes it.
describe('ScanRepo: deleting when a file cannot be deleted', () => {
    beforeEach(() => {
        localStorage.clear();
        state.docs.clear();
        state.pages.clear();
        state.deletedPaths = [];
        state.deleteShouldFail = false;

        state.docs.set('d1', {id: 'd1', pageIds: ['p1'], updatedAt: 0, pdfPath: 'docs/d1/final.pdf'});
        state.pages.set('p1', {
            id: 'p1',
            docId: 'd1',
            imagePath: 'docs/d1/pages/p1.jpg',
            thumbPath: 'docs/d1/thumbs/p1.jpg',
            words: [{text: 'hello'}]
        });
    });

    it('still removes the page from the library', async () => {
        state.deleteShouldFail = true;
        await new ScanRepo().deletePage('p1');
        expect(state.pages.has('p1')).toBe(false);
        expect(state.docs.get('d1')?.pageIds).toEqual([]);
    });

    it('still removes the document from the library', async () => {
        state.deleteShouldFail = true;
        await new ScanRepo().deleteDocCompletely('d1');
        expect(state.docs.has('d1')).toBe(false);
        expect(state.pages.has('p1')).toBe(false);
    });
});

describe('ScanRepo: search text of a document', () => {
    it('keeps the text the user corrected when a page is deleted (Dec 2026)', async () => {
        state.docs.clear();
        state.pages.clear();
        state.deleteShouldFail = false;
        state.docs.set('d1', {id: 'd1', pageIds: ['p1', 'p2'], updatedAt: 0, correctedOcrText: 'Invoice 42', searchIndex: 'Invoice 42'});
        for (const id of ['p1', 'p2']) {
            state.pages.set(id, {id, docId: 'd1', imagePath: `docs/d1/pages/${id}.jpg`, thumbPath: `docs/d1/thumbs/${id}.jpg`, words: [{text: `lnvoice ${id}`}]});
        }
        await new ScanRepo().deletePage('p2');
        const index = state.docs.get('d1')!.searchIndex!;
        expect(index).toContain('Invoice 42');
        expect(index).toContain('lnvoice p1');
        expect(index).not.toContain('p2');
    });
});

describe('ScanRepo: the pictures of a document', () => {
    const shown = async (limit: number, from?: 'start') =>
        (await new ScanRepo().getDocStrip('d1', limit, from))!.items.map(i => new TextDecoder().decode(i.thumbBytes));

    beforeEach(() => {
        state.docs.clear();
        state.pages.clear();
        state.docs.set('d1', {id: 'd1', pageIds: ['p1', 'p2', 'p3'], updatedAt: 0});
        for (const id of ['p1', 'p2', 'p3']) {
            state.pages.set(id, {id, docId: 'd1', imagePath: `docs/d1/pages/${id}.jpg`, thumbPath: `docs/d1/thumbs/${id}.jpg`});
        }
    });

    it('gives the first page as the cover in the library (Dec 2026: it was the last one)', async () => {
        expect(await shown(1, 'start')).toEqual(['docs/d1/thumbs/p1.jpg']);
    });

    it('still gives the last pages to the scan strip', async () => {
        expect(await shown(2)).toEqual(['docs/d1/thumbs/p2.jpg', 'docs/d1/thumbs/p3.jpg']);
    });

    it('skips a first page that is deleted with Undo pending', async () => {
        (state.pages.get('p1') as any).deletedAt = 5;
        expect(await shown(1, 'start')).toEqual(['docs/d1/thumbs/p2.jpg']);
    });
});

