import {describe, expect, it} from 'vitest';
import {peekStream} from '../../src/services/picked-file';

const streamOf = (...parts: number[][]) => new ReadableStream<Uint8Array>({
    start(c) {
        for (const p of parts) c.enqueue(Uint8Array.from(p));
        c.close();
    },
});

async function all(stream: ReadableStream<Uint8Array>): Promise<number[]> {
    const out: number[] = [];
    const reader = stream.getReader();
    for (;;) {
        const {done, value} = await reader.read();
        if (done) return out;
        out.push(...value);
    }
}

// Restore looks at the first 4 bytes of a backup, then reads it all from the start.
describe('peekStream', () => {
    it('gives the first bytes, and the stream still starts at the beginning', async () => {
        const {head, stream} = await peekStream(streamOf([1, 2], [3, 4, 5], [6]), 4);
        expect([...head]).toEqual([1, 2, 3, 4]);
        expect(await all(stream)).toEqual([1, 2, 3, 4, 5, 6]);
    });

    it('works on a file shorter than the peek, and on an empty one', async () => {
        const short = await peekStream(streamOf([9]), 4);
        expect([...short.head]).toEqual([9]);
        expect(await all(short.stream)).toEqual([9]);
        const empty = await peekStream(streamOf(), 4);
        expect(empty.head.length).toBe(0);
        expect(await all(empty.stream)).toEqual([]);
    });
});
