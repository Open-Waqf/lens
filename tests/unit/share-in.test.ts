import fs from 'node:fs';
import {describe, expect, it} from 'vitest';
import {photoKind} from '../../src/services/share-in';

// Share to Lens: what another app shares is checked by its first bytes, not by the type
// that app declares.
describe('photoKind', () => {
    const head = (file: string) => new Uint8Array(fs.readFileSync(file).subarray(0, 12));

    it('knows a JPEG and a PNG from their first bytes', () => {
        expect(photoKind(head('tests/fixtures/photos/french-invoice.jpg'))).toEqual({type: 'image/jpeg', ext: 'jpg'});
        expect(photoKind(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]))).toEqual({type: 'image/png', ext: 'png'});
    });

    it('knows a WebP, and not another RIFF file (a WAV sound)', () => {
        const riff = (kind: string) => new TextEncoder().encode(`RIFF\u0001\u0002\u0003\u0004${kind}`);
        expect(photoKind(riff('WEBP'))).toEqual({type: 'image/webp', ext: 'webp'});
        expect(photoKind(riff('WAVE'))).toBeNull();
    });

    it('refuses a PDF, a text file and an empty file', () => {
        expect(photoKind(new TextEncoder().encode('%PDF-1.7 abcdef'))).toBeNull();
        expect(photoKind(head('package.json'))).toBeNull();
        expect(photoKind(new Uint8Array(0))).toBeNull();
    });
});
