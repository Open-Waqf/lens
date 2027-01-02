import fs from 'node:fs';
import {describe, expect, it} from 'vitest';
import config from '../../capacitor.config';

describe('Capacitor config', () => {
    it('keeps light system bar icons, because the app is dark in phone light mode too', () => {
        // Regression (Nov 2026): with the default style, phone light mode drew dark status bar
        // icons on the dark app background, almost invisible.
        expect((config.plugins as any)?.SystemBars?.style).toBe('DARK');
    });

    it('is dark behind the page while the app starts, in phone light mode too', () => {
        // Regression (Jan 2027): a white flash at start on a phone in light mode.
        expect(config.backgroundColor).toBe('#020617');
        // The strips behind the system bars take the colour of the Android theme instead.
        const res = 'android/app/src/main/res/values/';
        expect(fs.readFileSync(res + 'styles.xml', 'utf8')).toMatch(/name="AppTheme\.NoActionBar"[^]*?name="android:windowBackground">@color\/app_background<[^]*?<\/style>/);
        expect(fs.readFileSync(res + 'splash.xml', 'utf8')).toContain('<color name="app_background">#020617</color>');
    });

    it('declares no notification plugins (Lens sends no notifications)', () => {
        expect(Object.keys(config.plugins || {})).toEqual(['SystemBars']);
    });
});
