import type {DocRecord, PageRecord} from '../domain/types';
import {safeBackupPath} from './backup-path';

/** An id becomes part of a file path (docs/<id>/pages/...), so it must be one plain name. */
function isSafeId(id: unknown): id is string {
    return typeof id === 'string' && id !== '' && id !== '.' && id !== '..' && !/[/\\\0]/.test(id);
}

function isSafePath(path: unknown): path is string {
    try {
        // Also refuses a path the check would change (a leading slash): what is stored must
        // be exactly what was checked.
        return typeof path === 'string' && safeBackupPath(path) === path;
    } catch {
        return false;
    }
}

/**
 * Check every path and id the records of a backup bring, before they reach the library.
 *
 * The app later reads, replaces and deletes the files these paths name, so a backup made by
 * someone else must not point outside the app's document folders. Returns null when an id is
 * unusable (not a Lens backup). A bad thumbnail or PDF path never costs the user a page: the
 * page image stands in for the thumbnail, and the PDF is made again from the pages. A page
 * image path needs no check here: restore only accepts a page whose file arrived under a
 * checked path.
 */
export function checkBackupRecords(docs: DocRecord[], pages: PageRecord[]): {docs: DocRecord[]; pages: PageRecord[]} | null {
    if (!docs.every((d) => isSafeId(d.id)) || !pages.every((p) => isSafeId(p.id) && isSafeId(p.docId))) return null;
    return {
        docs: docs.map((d) => (d.pdfPath && !isSafePath(d.pdfPath) ? {...d, pdfPath: undefined} : d)),
        pages: pages.map((p) => (p.thumbPath && !isSafePath(p.thumbPath) ? {...p, thumbPath: p.imagePath} : p)),
    };
}
