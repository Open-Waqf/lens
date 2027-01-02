import type {DocRecord, PageRecord} from '../domain/types';
import {db} from './db';
import {findOrphanStorageFiles} from './storage-audit';

type PageCandidate = {
    imagePath?: string;
    thumbPath?: string;
};

type DocCandidate = {
    pageByStem: Map<string, PageCandidate>;
    pdfPath?: string;
};

export type RebuildIndexResult = {
    docsRecovered: number;
    pagesRecovered: number;
};

function upsertDocCandidate(map: Map<string, DocCandidate>, docId: string): DocCandidate {
    const existing = map.get(docId);
    if (existing) return existing;
    const created: DocCandidate = {pageByStem: new Map()};
    map.set(docId, created);
    return created;
}

function parseCandidates(paths: string[]): Map<string, DocCandidate> {
    const docs = new Map<string, DocCandidate>();

    const pageRe = /^docs\/([^/]+)\/pages\/([^/]+)\.jpg$/i;
    const thumbRe = /^docs\/([^/]+)\/thumbs\/([^/]+)\.jpg$/i;
    const pdfRe = /^docs\/([^/]+)\/.+\.pdf$/i;

    for (const path of paths) {
        const pageMatch = path.match(pageRe);
        if (pageMatch) {
            const doc = upsertDocCandidate(docs, pageMatch[1]);
            const stem = pageMatch[2];
            const candidate = doc.pageByStem.get(stem) ?? {};
            candidate.imagePath = path;
            doc.pageByStem.set(stem, candidate);
            continue;
        }

        const thumbMatch = path.match(thumbRe);
        if (thumbMatch) {
            const doc = upsertDocCandidate(docs, thumbMatch[1]);
            const stem = thumbMatch[2];
            const candidate = doc.pageByStem.get(stem) ?? {};
            candidate.thumbPath = path;
            doc.pageByStem.set(stem, candidate);
            continue;
        }

        const pdfMatch = path.match(pdfRe);
        if (pdfMatch) {
            const doc = upsertDocCandidate(docs, pdfMatch[1]);
            if (!doc.pdfPath) doc.pdfPath = path;
        }
    }

    return docs;
}

/**
 * Makes documents again from page files that no document points to.
 *
 * Existing documents keep their title, folder and text. Until Jan 2027 this emptied the list
 * first and rebuilt everything from the files, so documents scanned or restored after the
 * list was lost came back without any of that.
 */
export async function rebuildLibraryIndexFromFiles(): Promise<RebuildIndexResult> {
    const candidates = parseCandidates(await findOrphanStorageFiles());
    let docsRecovered = 0;
    let pagesRecovered = 0;

    await db.transaction('rw', db.docs, db.pages, async () => {
        const docs: DocRecord[] = [];
        const pages: PageRecord[] = [];
        const existingDocs = new Map((await db.docs.toArray()).map(d => [d.id, d]));
        const usedPageIds = new Set((await db.pages.toArray()).map(p => p.id));
        const now = Date.now();

        for (const docId of Array.from(candidates.keys()).sort()) {
            const candidate = candidates.get(docId)!;
            const pageIds: string[] = [];

            for (const stem of Array.from(candidate.pageByStem.keys()).sort()) {
                const pageCandidate = candidate.pageByStem.get(stem)!;
                if (!pageCandidate.imagePath) continue;

                let pageId = `${docId}:${stem}`;
                while (usedPageIds.has(pageId)) pageId += '_r'; // never overwrite a page in the list
                usedPageIds.add(pageId);

                pages.push({
                    id: pageId,
                    docId,
                    imagePath: pageCandidate.imagePath,
                    thumbPath: pageCandidate.thumbPath ?? `docs/${docId}/thumbs/${stem}.jpg`,
                    width: 0,
                    height: 0,
                    rotation: 0,
                    createdAt: now + pages.length,
                    ocrStatus: 'pending',
                });
                pageIds.push(pageId);
            }

            if (pageIds.length === 0) continue;

            const existing = existingDocs.get(docId);
            docs.push(existing ? {
                // The document is in the list, but not these pages (a restored older backup).
                ...existing,
                pageIds: [...existing.pageIds, ...pageIds],
                updatedAt: now,
            } : {
                id: docId,
                title: `Recovered ${docId.slice(0, 8)}`,
                folder: null,
                tags: [],
                createdAt: now,
                updatedAt: now,
                pageIds,
                pdfPath: candidate.pdfPath,
            });
        }

        if (docs.length > 0) await db.docs.bulkPut(docs);
        if (pages.length > 0) await db.pages.bulkPut(pages);
        docsRecovered = docs.length;
        pagesRecovered = pages.length;
    });

    return {docsRecovered, pagesRecovered};
}
