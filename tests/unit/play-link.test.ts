import {describe, expect, it} from 'vitest';
import {PLAY_URL, showPlayLink} from '../../src/services/play-link';

const UA = {
    android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
    windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
    mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
    iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    ipad: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
};
const nav = (userAgent: string, maxTouchPoints = 0) => ({userAgent, maxTouchPoints});

describe('showPlayLink', () => {
    it('shows the link on an Android browser and on a computer', () => {
        expect(showPlayLink(nav(UA.android, 5), false)).toBe(true);
        expect(showPlayLink(nav(UA.windows), false)).toBe(true);
        expect(showPlayLink(nav(UA.mac), false)).toBe(true);
    });

    it('hides it inside the Android app', () => {
        expect(showPlayLink(nav(UA.android, 5), true)).toBe(false);
    });

    it('hides it on an iPhone and an iPad, also an iPad that says "Macintosh"', () => {
        expect(showPlayLink(nav(UA.iphone, 5), false)).toBe(false);
        expect(showPlayLink(nav(UA.ipad, 5), false)).toBe(false);
        expect(showPlayLink(nav(UA.mac, 5), false)).toBe(false);
    });

    it('points to the app on Google Play', () => {
        expect(PLAY_URL).toBe('https://play.google.com/store/apps/details?id=org.openwaqf.lens');
    });
});
