import {App} from '@capacitor/app';
import {Capacitor, type PluginListenerHandle} from '@capacitor/core';

/**
 * One rule for the Android Back button, on every screen:
 *   1. Back closes what is open on top (a question, the page viewer, a sheet, the editor).
 *   2. Then it goes to the library.
 *   3. From the library it leaves the app.
 *
 * Whatever opens on top of a screen adds a handler here and removes it when it closes. The
 * newest one is asked first; it returns true when it used the press.
 *
 * The page history is never used: every screen change adds to it, so Back went from the
 * library to the scan screen and back again without end (seen on a phone, Dec 2026).
 */
export type BackHandler = () => boolean;

const handlers: BackHandler[] = [];

/** Returns the function that removes the handler again. */
export function onBack(handler: BackHandler): () => void {
    handlers.push(handler);
    return () => {
        const i = handlers.lastIndexOf(handler);
        if (i >= 0) handlers.splice(i, 1);
    };
}

/** True when something open on top used the Back press. */
export function closeTopLayer(): boolean {
    for (const handler of [...handlers].reverse()) if (handler()) return true;
    return false;
}

/** Listen to the Back button. `isLocked`: nothing behind the lock screen may react to it. */
export async function listenToBackButton(isLocked: () => boolean): Promise<PluginListenerHandle | null> {
    if (!Capacitor.isNativePlatform()) return null;
    return App.addListener('backButton', () => {
        if (!isLocked()) {
            if (closeTopLayer()) return;
            if (!/^#\/library(\?|$)/.test(location.hash)) {
                location.hash = '#/library';
                return;
            }
        }
        void App.minimizeApp();
    });
}
