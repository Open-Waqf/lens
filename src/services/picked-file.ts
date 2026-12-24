import {Capacitor} from '@capacitor/core';
import {base64ToBytes, bytesToBlob} from '../lib/bytes';

type PickedFileLike = {
    name?: string;
    path?: string;
    mimeType?: string;
    data?: string;
    blob?: Blob;
};

/** The file the user picked could not be opened or read to its end. */
export class FileReadError extends Error {
    constructor(cause?: unknown) {
        super('file_unreadable');
        this.name = 'FileReadError';
        if (cause) console.warn('Picked file not readable', cause);
    }
}

/**
 * A picked file as a stream of bytes.
 *
 * On Android the picker gives an address (content://...), not the bytes. The app's own
 * local server opens that address, and the page reads it piece by piece, as fast as it
 * can use the pieces. Before Dec 2026 the picker was asked for the whole file as one text
 * string: a backup of 54 MB ran out of memory on the Android side, and Lens showed nothing
 * (seen on a moto g75, 24 Dec 2026). Never ask the picker for `readData` again.
 */
export async function pickedFileStream(file: PickedFileLike): Promise<ReadableStream<Uint8Array>> {
    if (file.blob instanceof Blob) return file.blob.stream();
    if (typeof file.data === 'string' && file.data.length > 0) {
        return bytesToBlob(await base64ToBytes(file.data), file.mimeType || 'application/octet-stream').stream();
    }
    if (!file.path) throw new FileReadError('no path');
    let res: Response;
    try {
        res = await fetch(Capacitor.convertFileSrc(file.path));
    } catch (e) {
        throw new FileReadError(e);
    }
    if (!res.ok || !res.body) throw new FileReadError(`status ${res.status}`);
    return readErrorsAsFileReadError(res.body);
}

/** A picked file whole, in memory: for photos (a few MB each), never for a backup. */
export async function pickedFileToBlob(file: PickedFileLike): Promise<Blob> {
    try {
        const blob = await new Response(await pickedFileStream(file)).blob();
        return file.mimeType ? new Blob([blob], {type: file.mimeType}) : blob;
    } catch (e) {
        throw e instanceof FileReadError ? e : new FileReadError(e);
    }
}

/** A read that fails half way (the file went away, a cloud file stopped) is named as such. */
function readErrorsAsFileReadError(body: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
    const reader = body.getReader();
    return new ReadableStream<Uint8Array>({
        async pull(controller) {
            try {
                const {done, value} = await reader.read();
                if (done) controller.close();
                else controller.enqueue(value);
            } catch (e) {
                controller.error(new FileReadError(e));
            }
        },
        cancel: (reason) => reader.cancel(reason),
    });
}

/**
 * The first bytes of a stream, and a stream that still gives everything from the start.
 */
export async function peekStream(stream: ReadableStream<Uint8Array>, count: number): Promise<{head: Uint8Array; stream: ReadableStream<Uint8Array>}> {
    const reader = stream.getReader();
    const parts: Uint8Array[] = [];
    let have = 0;
    while (have < count) {
        const {done, value} = await reader.read();
        if (done) break;
        parts.push(value);
        have += value.length;
    }
    const all = new Uint8Array(have);
    let at = 0;
    for (const p of parts) {
        all.set(p, at);
        at += p.length;
    }
    let first = true;
    const rest = new ReadableStream<Uint8Array>({
        async pull(controller) {
            if (first) {
                first = false;
                if (all.length) {
                    controller.enqueue(all);
                    return;
                }
            }
            try {
                const {done, value} = await reader.read();
                if (done) controller.close();
                else controller.enqueue(value);
            } catch (e) {
                controller.error(e);
            }
        },
        cancel: (reason) => reader.cancel(reason),
    });
    return {head: all.slice(0, count), stream: rest};
}
