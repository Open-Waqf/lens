export function bytesToBase64(bytes: Uint8Array): Promise<string> {
    return new Promise((resolve, reject) => {
        // Fix 1: Cast to 'any' or 'BlobPart[]' to satisfy strict buffer types
        const blob = new Blob([bytes] as BlobPart[]);

        const reader = new FileReader();
        reader.onload = () => {
            const res = reader.result as string;
            const comma = res.indexOf(',');
            resolve(comma > -1 ? res.substring(comma + 1) : res);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}

export async function base64ToBytes(base64: string): Promise<Uint8Array> {
    const res = await fetch(`data:application/octet-stream;base64,${base64}`);
    const blob = await res.blob();
    return new Uint8Array(await blob.arrayBuffer());
}

/** Join small pieces of a stream into blocks of at least `size` bytes (the last may be smaller). */
export async function* inBlocks(chunks: AsyncIterable<Uint8Array>, size: number): AsyncGenerator<Uint8Array> {
    let parts: Uint8Array[] = [];
    let length = 0;
    const join = () => {
        const out = new Uint8Array(length);
        let at = 0;
        for (const p of parts) {
            out.set(p, at);
            at += p.length;
        }
        parts = [];
        length = 0;
        return out;
    };
    for await (const chunk of chunks) {
        parts.push(chunk);
        length += chunk.length;
        if (length >= size) yield join();
    }
    if (length > 0) yield join();
}

export function toArrayBuffer(buffer: BlobPart | Uint8Array): ArrayBuffer {
    if (buffer instanceof Uint8Array) {
        // Fix 2: Cast the return type explicitly to ArrayBuffer
        return buffer.buffer.slice(
            buffer.byteOffset,
            buffer.byteOffset + buffer.byteLength
        ) as ArrayBuffer;
    }
    return buffer as ArrayBuffer;
}

export function bytesToBlob(bytes: Uint8Array, mime: string): Blob {
    return new Blob([toArrayBuffer(bytes)], {type: mime});
}
