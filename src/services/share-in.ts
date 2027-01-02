import {Capacitor, registerPlugin, type PluginListenerHandle} from '@capacitor/core';
import {pickedFileToBlob} from './picked-file';

// "Share to Lens" (Android): another app shares photos and the user picks Lens.
// The Android side (ShareInPlugin.java) keeps only the addresses. The bytes are read here.

type ShareInPlugin = {
    take(): Promise<{items: Array<{uri: string; mimeType?: string}>; refused: number; tooMany?: number}>;
    addListener(event: 'shared', handler: () => void): Promise<PluginListenerHandle>;
};

const ShareIn = registerPlugin<ShareInPlugin>('ShareIn');

export type SharedPhotos = {
    files: File[];
    /** Shared things that are not a photo Lens can open. */
    refused: number;
    /** Photos that could not be read. */
    unread: number;
    /** Files left out because one document has a page limit. */
    tooMany: number;
};

/**
 * JPEG, PNG or WebP, told from the first bytes. The type another app declares is not
 * trusted: it can be wrong or missing.
 */
export function photoKind(head: Uint8Array): {type: string; ext: string} | null {
    const starts = (...bytes: number[]) => bytes.every((b, i) => head[i] === b);
    if (starts(0xff, 0xd8, 0xff)) return {type: 'image/jpeg', ext: 'jpg'};
    if (starts(0x89, 0x50, 0x4e, 0x47)) return {type: 'image/png', ext: 'png'};
    if (starts(0x52, 0x49, 0x46, 0x46) && head[8] === 0x57 && head[9] === 0x45 && head[10] === 0x42 && head[11] === 0x50) {
        return {type: 'image/webp', ext: 'webp'};
    }
    return null;
}

/** The photos another app shared with Lens, once. null: nothing was shared. */
export async function takeSharedPhotos(): Promise<SharedPhotos | null> {
    if (!Capacitor.isNativePlatform()) return null;
    const {items, refused, tooMany = 0} = await ShareIn.take();
    if (!items.length && !refused && !tooMany) return null;
    const out: SharedPhotos = {files: [], refused, unread: 0, tooMany};
    for (const [i, item] of items.entries()) {
        try {
            const blob = await pickedFileToBlob({path: item.uri});
            const kind = photoKind(new Uint8Array(await blob.slice(0, 12).arrayBuffer()));
            if (kind) out.files.push(new File([blob], `shared-${i + 1}.${kind.ext}`, {type: kind.type}));
            else out.refused++;
        } catch {
            out.unread++;
        }
    }
    return out;
}

/** Called when photos are shared while Lens is already running. */
export async function listenToShares(onShared: () => void): Promise<PluginListenerHandle | null> {
    if (!Capacitor.isNativePlatform()) return null;
    return ShareIn.addListener('shared', onShared);
}
