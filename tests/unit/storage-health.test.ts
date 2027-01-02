import {beforeEach, describe, expect, it, vi} from 'vitest';

const mockState = vi.hoisted(() => ({
    isNative: false,
    docsCount: 0,
    pagesCount: 0,
    linked: [] as string[],
    opfsFiles: [] as string[],
    nativeEntries: [] as Array<{ name: string; type?: 'file' | 'directory'; size?: number }>,
    nativeFiles: [] as Array<{ name: string; type: 'file' }>
}));

vi.mock('@capacitor/core', () => ({
    Capacitor: {
        isNativePlatform: () => mockState.isNative
    }
}));

vi.mock('@capacitor/filesystem', () => ({
    Directory: {Data: 'DATA'},
    Filesystem: {
        // Only the top folder has entries: the document folders in it are empty.
        readdir: vi.fn(async ({path}: {path: string}) => ({files: path === 'docs' ? mockState.nativeEntries : mockState.nativeFiles}))
    }
}));

vi.mock('../../src/services/db', () => ({
    db: {
        docs: {count: vi.fn(async () => mockState.docsCount), toArray: async () => []},
        pages: {count: vi.fn(async () => mockState.pagesCount), toArray: async () => mockState.linked.map((p) => ({imagePath: p, thumbPath: p}))},
        transaction: async (_m: string, _d: unknown, _p: unknown, fn: () => Promise<void>) => fn(),
    }
}));

vi.mock('../../src/services/filestore/opfs-store', () => ({
    opfsListFiles: vi.fn(async () => mockState.opfsFiles)
}));

describe('storage-health', () => {
    beforeEach(() => {
        localStorage.clear();
        mockState.isNative = false;
        mockState.docsCount = 0;
        mockState.pagesCount = 0;
        mockState.linked = [];
        mockState.opfsFiles = [];
        mockState.nativeEntries = [];
        mockState.nativeFiles = [];
    });

    it('flags possible index loss when DB is empty but files exist on web', async () => {
        mockState.opfsFiles = ['docs/a/pages/p1.jpg'];
        const svc = await import('../../src/services/storage-health');

        const report = await svc.runStorageHealthProbe();

        expect(report.possibleIndexLoss).toBe(true);
        expect(localStorage.getItem(svc.RISK_FLAG_KEY)).toBeTruthy();
        expect(svc.hasIndexLossRiskFlag()).toBe(true);
    });

    it('keeps the flag while a page is in no document, and clears it when none is left', async () => {
        mockState.opfsFiles = ['docs/a/pages/p1.jpg'];
        const svc = await import('../../src/services/storage-health');
        await svc.runStorageHealthProbe();
        expect(svc.hasIndexLossRiskFlag()).toBe(true);

        // One new document: the lost page is still lost (Jan 2027: the flag was cleared here).
        mockState.docsCount = 1;
        mockState.pagesCount = 1;
        mockState.opfsFiles = ['docs/a/pages/p1.jpg', 'docs/b/pages/n1.jpg'];
        mockState.linked = ['docs/b/pages/n1.jpg'];
        expect((await svc.runStorageHealthProbe()).possibleIndexLoss).toBe(true);
        expect(svc.hasIndexLossRiskFlag()).toBe(true);

        mockState.linked = ['docs/b/pages/n1.jpg', 'docs/a/pages/p1.jpg'];
        const report = await svc.runStorageHealthProbe();
        expect(report.possibleIndexLoss).toBe(false);
        expect(svc.hasIndexLossRiskFlag()).toBe(false);
    });

    it('uses native docs directory listing on native platform', async () => {
        mockState.isNative = true;
        mockState.nativeEntries = [{name: 'doc1', type: 'directory'}];
        mockState.nativeFiles = [{name: 'p1.jpg', type: 'file'}];
        const svc = await import('../../src/services/storage-health');

        const report = await svc.runStorageHealthProbe();
        expect(report.filesUnderDocs).toBe(1);
        expect(report.possibleIndexLoss).toBe(true);
    });

    it('does not take the empty folder of a deleted document for lost files (Dec 2026)', async () => {
        mockState.isNative = true;
        mockState.nativeEntries = [{name: 'doc1', type: 'directory'}];
        const svc = await import('../../src/services/storage-health');

        const report = await svc.runStorageHealthProbe();
        expect(report.possibleIndexLoss).toBe(false);
        expect(svc.hasIndexLossRiskFlag()).toBe(false);
    });
});
