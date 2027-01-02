import {beforeEach, describe, expect, it} from 'vitest';
import {i18n} from '../../src/lib/i18n';

describe('i18n single-file registry behavior', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it('applies html lang/dir from locale metadata', () => {
        i18n.setLocale('en');
        expect(document.documentElement.lang).toBe('en');
        expect(document.documentElement.dir).toBe('ltr');

        i18n.setLocale('ar');
        expect(document.documentElement.lang).toBe('ar');
        expect(document.documentElement.dir).toBe('rtl');
    });

    it('fills a placeholder every time it appears, and takes the value as it is (Jan 2027)', () => {
        i18n.setLocale('en');
        const text = '{{n}} of {{total}}, {{n}} left' as Parameters<typeof i18n.t>[0];
        expect(i18n.t(text, {n: 3, total: '$& 5'})).toBe('3 of $& 5, 3 left');
    });

    it('exposes available locale metadata', () => {
        const locales = i18n.getAvailableLocales();
        expect(locales.some(l => l.code === 'en' && l.dir === 'ltr')).toBe(true);
        expect(locales.some(l => l.code === 'ar' && l.dir === 'rtl')).toBe(true);
    });
});
