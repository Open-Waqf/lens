import {Capacitor} from '@capacitor/core';
import {Directory, Filesystem} from '@capacitor/filesystem';
import {db} from './db';
import {opfsListFiles} from './filestore/opfs-store';
import {findOrphanStorageFiles, listStoredDocFiles} from './storage-audit';

export const RISK_FLAG_KEY = 'sahifah.storageRisk.indexMissing';

export type StorageHealthReport = {
    docsInDb: number;
    pagesInDb: number;
    filesUnderDocs: number;
    possibleIndexLoss: boolean;
};

async function countNativeDocsEntries(): Promise<number> {
    try {
        const listing = await Filesystem.readdir({
            path: 'docs',
            directory: Directory.Data
        });
        return listing.files.length;
    } catch {
        return 0;
    }
}

async function countWebDocFiles(): Promise<number> {
    try {
        const files = await opfsListFiles('docs');
        return files.length;
    } catch {
        return 0;
    }
}

/** A page image Recover can bring back (docs/<id>/pages/<page>.jpg). */
function isPageImagePath(path: string): boolean {
    return /^docs\/[^/]+\/pages\/[^/]+\.jpg$/i.test(path);
}

export async function runStorageHealthProbe(): Promise<StorageHealthReport> {
    const [docsInDb, pagesInDb] = await Promise.all([
        db.docs.count(),
        db.pages.count()
    ]);

    let filesUnderDocs = Capacitor.isNativePlatform()
        ? await countNativeDocsEntries()
        : await countWebDocFiles();
    if (Capacitor.isNativePlatform() && docsInDb === 0 && pagesInDb === 0 && filesUnderDocs > 0) {
        // An empty library: only real files mean lost documents. A deleted document left its
        // empty folders behind, and those alone showed "metadata loss" (Dec 2026). The files
        // are only counted in this case, so a full library does not start slower.
        filesUnderDocs = (await listStoredDocFiles()).length;
    }

    let possibleIndexLoss =
        docsInDb === 0 &&
        pagesInDb === 0 &&
        filesUnderDocs > 0;
    if (!possibleIndexLoss && hasIndexLossRiskFlag() && filesUnderDocs > 0) {
        // The list was lost before, and there are new documents since (a scan, a restored
        // backup). The old pages are still at risk until they are recovered, so the warning
        // stays while a page file is in no document. Only read in this case, so a healthy
        // library does not start slower.
        possibleIndexLoss = (await findOrphanStorageFiles()).some(isPageImagePath);
    }

    if (possibleIndexLoss) {
        localStorage.setItem(RISK_FLAG_KEY, String(Date.now()));
        console.warn('[storage-health] Possible index loss detected', {
            docsInDb,
            pagesInDb,
            filesUnderDocs,
            platform: Capacitor.isNativePlatform() ? 'native' : 'web',
        });
    } else {
        localStorage.removeItem(RISK_FLAG_KEY);
    }

    return {
        docsInDb,
        pagesInDb,
        filesUnderDocs,
        possibleIndexLoss,
    };
}

export function hasIndexLossRiskFlag(): boolean {
    return !!localStorage.getItem(RISK_FLAG_KEY);
}
