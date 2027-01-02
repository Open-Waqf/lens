import {beforeEach, describe, expect, it, vi} from 'vitest';

const mockState = vi.hoisted(() => ({
    isNative: false,
    opfsFiles: [] as string[],
    writtenDocs: [] as Array<Record<string, unknown>>,
    writtenPages: [] as Array<Record<string, unknown>>,
}));

vi.mock('@capacitor/core', () => ({
    Capacitor: {
        isNativePlatform: () => mockState.isNative
    }
}));

vi.mock('@capacitor/filesystem', () => ({
    Directory: {Data: 'DATA'},
    Filesystem: {
        readdir: vi.fn(async () => ({files: []}))
    }
}));

vi.mock('../../src/services/filestore/opfs-store', () => ({
    opfsListFiles: vi.fn(async () => mockState.opfsFiles)
}));

vi.mock('../../src/services/db', () => {
    const table = (key: 'writtenDocs' | 'writtenPages') => ({
        toArray: async () => mockState[key],
        bulkPut: async (rows: Array<Record<string, unknown>>) => {
            const ids = new Set(rows.map((r) => r.id));
            mockState[key] = [...mockState[key].filter((r) => !ids.has(r.id)), ...rows];
        },
    });
    return {
        db: {
            docs: table('writtenDocs'),
            pages: table('writtenPages'),
            transaction: async (_mode: string, _docs: unknown, _pages: unknown, fn: () => Promise<void>) => fn(),
        },
    };
});

describe('rebuild-index', () => {
    beforeEach(() => {
        mockState.isNative = false;
        mockState.opfsFiles = [];
        mockState.writtenDocs = [];
        mockState.writtenPages = [];
    });

    it('rebuilds docs/pages records from files', async () => {
        mockState.opfsFiles = [
            'docs/docA/pages/p1.jpg',
            'docs/docA/thumbs/p1.jpg',
            'docs/docA/pages/p2.jpg',
            'docs/docB/pages/x1.jpg',
            'docs/docB/exports/final.pdf',
            'docs/docB/thumbs/x1.jpg',
        ];

        const svc = await import('../../src/services/rebuild-index');
        const result = await svc.rebuildLibraryIndexFromFiles();

        expect(result.docsRecovered).toBe(2);
        expect(result.pagesRecovered).toBe(3);

        expect(mockState.writtenDocs).toHaveLength(2);
        expect(mockState.writtenPages).toHaveLength(3);

        const docB = mockState.writtenDocs.find((d) => d.id === 'docB');
        expect(docB?.pdfPath).toBe('docs/docB/exports/final.pdf');
    });

    it('adds lost pages to the list and changes nothing that is in it (Jan 2027)', async () => {
        const kept = {id: 'docA', title: 'Contract', folder: 'Work', tags: [], pageIds: ['docA:p2'], createdAt: 1, updatedAt: 1};
        const other = {id: 'docB', title: 'Bill', folder: null, tags: [], pageIds: ['b1'], createdAt: 1, updatedAt: 1};
        mockState.writtenDocs = [kept, other];
        mockState.writtenPages = [
            // Edited since: its id is the name of another file, which must not take its place.
            {id: 'docA:p2', docId: 'docA', imagePath: 'docs/docA/pages/edited.jpg', thumbPath: 'docs/docA/thumbs/edited.jpg'},
            {id: 'b1', docId: 'docB', imagePath: 'docs/docB/pages/b1.jpg', thumbPath: 'docs/docB/thumbs/b1.jpg'},
        ];
        mockState.opfsFiles = ['docs/docA/pages/edited.jpg', 'docs/docA/pages/p1.jpg', 'docs/docA/pages/p2.jpg', 'docs/docB/pages/b1.jpg'];

        const svc = await import('../../src/services/rebuild-index');
        expect(await svc.rebuildLibraryIndexFromFiles()).toEqual({docsRecovered: 1, pagesRecovered: 2});

        expect(mockState.writtenDocs.find((d) => d.id === 'docB')).toEqual(other);
        expect(mockState.writtenDocs.find((d) => d.id === 'docA')).toMatchObject({title: 'Contract', folder: 'Work', pageIds: ['docA:p2', 'docA:p1', 'docA:p2_r']});
        expect(mockState.writtenPages.find((p) => p.id === 'docA:p2')?.imagePath).toBe('docs/docA/pages/edited.jpg');
        expect(mockState.writtenPages).toHaveLength(4);
    });

    it('ignores non-page files and docs with no recoverable pages', async () => {
        mockState.opfsFiles = [
            'docs/docC/thumbs/orphan.jpg',
            'docs/docC/exports/only.pdf',
            'docs/docD/misc/note.txt',
        ];

        const svc = await import('../../src/services/rebuild-index');
        const result = await svc.rebuildLibraryIndexFromFiles();

        expect(result.docsRecovered).toBe(0);
        expect(result.pagesRecovered).toBe(0);
        expect(mockState.writtenDocs).toHaveLength(0);
        expect(mockState.writtenPages).toHaveLength(0);
    });
});
