import {describe, expect, it} from 'vitest';
import {inBlocks} from '../../src/lib/bytes';

async function* pieces(sizes: number[]) {
    let n = 0;
    for (const s of sizes) yield Uint8Array.from({length: s}, () => n++ % 256);
}

// A backup is made of many pieces of 8 to 12 bytes; on Android each write is a call to the
// phone's side (Dec 2026 deep dive, P2).
describe('inBlocks', () => {
    it('joins small pieces and keeps every byte in order', async () => {
        const sizes = [8, 12, 108, 8, 12, 292, 1];
        const out: Uint8Array[] = [];
        for await (const b of inBlocks(pieces(sizes), 128)) out.push(b);
        expect(out.map((b) => b.length)).toEqual([128, 312, 1]);
        const all = out.flatMap((b) => [...b]);
        expect(all).toEqual(Array.from({length: 441}, (_, i) => i % 256));
        expect(out.length).toBeLessThan(sizes.length);
    });

    it('gives nothing for an empty stream', async () => {
        for await (const _ of inBlocks(pieces([]), 10)) throw new Error('unexpected block');
    });
});
