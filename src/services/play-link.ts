import {Capacitor} from '@capacitor/core';

/** The app's page on Google Play. */
export const PLAY_URL = 'https://play.google.com/store/apps/details?id=org.openwaqf.lens';

type Nav = Pick<Navigator, 'userAgent' | 'maxTouchPoints'>;

/**
 * The Google Play link is for the website only. Hidden inside the Android app, and on an
 * iPhone or iPad, where Google Play does not exist. Shown on a computer: Google Play's web
 * page can install the app on the visitor's Android phone.
 */
export function showPlayLink(nav: Nav = navigator, native = !!Capacitor?.isNativePlatform?.()): boolean {
    if (native) return false;
    if (/iPhone|iPad|iPod/.test(nav.userAgent)) return false;
    // An iPad says "Macintosh" like a Mac, but a Mac has no touch screen.
    return !(/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1);
}
