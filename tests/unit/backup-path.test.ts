import {describe, expect, it} from 'vitest';
import {safeBackupPath} from '../../src/lib/backup-path';

describe('safeBackupPath', () => {
    it('keeps the paths the app writes', () => {
        expect(safeBackupPath('docs/abc/pages/p1.jpg')).toBe('docs/abc/pages/p1.jpg');
        expect(safeBackupPath('docs/abc/thumbs/p1_2.jpg')).toBe('docs/abc/thumbs/p1_2.jpg');
        expect(safeBackupPath('pages/p1.jpg')).toBe('pages/p1.jpg');
    });

    it('drops leading slashes, as before', () => {
        expect(safeBackupPath('/docs/abc/pages/p1.jpg')).toBe('docs/abc/pages/p1.jpg');
    });

    it.each([
        'docs/../x.jpg',
        'docs/....//x.jpg',
        'docs/abc/../../x.jpg',
        'docs/./x.jpg',
        'docs//x.jpg',
        'docs\\..\\x.jpg',
        'docs/a\0.jpg',
        '../docs/x.jpg',
        'other/x.jpg',
        'docs',
        'docs/',
        '',
    ])('refuses %j', (path) => {
        expect(() => safeBackupPath(path)).toThrow(/unauthorized file path/);
    });
});
