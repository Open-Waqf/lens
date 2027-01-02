import {html, LitElement} from 'lit';
import {customElement, state} from 'lit/decorators.js';
import {App} from '@capacitor/app';
import {Capacitor} from '@capacitor/core';
import {settings} from "../services/settings";

import '../pages/scan-page';
import '../pages/library-page';
import '../pages/doc-page';
import '../pages/settings-page';
import '../components/auth-lock';
import '../components/toast-notification'

import {ConfirmModal} from '../components/confirm-modal';
import {getPersistenceStatus, type PersistenceStatus} from '../services/storage-persistence';
import {garbageCollectOpfsDocs} from '../services/opfs-gc';
import {AuthService} from '../services/auth-service';
import {sweepTempFiles} from '../services/share';
import {purgeDeleted} from '../services/pending-delete';
import {listenToBackButton} from '../services/back-button';
import {listenToShares, takeSharedPhotos} from '../services/share-in';
import {setPendingImport} from '../services/pending-import';
import {ScanRepo} from '../pages/scan/scan-repo';
import {syncPrivacyScreen} from '../services/privacy-screen';
import {resetAllStorage} from '../services/reset-storage';
import {showToast} from "../components/toast-notification";
import {hasIndexLossRiskFlag, runStorageHealthProbe} from '../services/storage-health';
import {i18n, t} from '../lib/i18n';
import {db} from '../services/db';
import {MAX_PAGES_PER_BATCH, type ScanStage} from '../pages/scan/scan-session-state';
import {isRestoring} from '../services/session-state';

type Route =
    | { name: 'library' }
    | { name: 'scan' }
    | { name: 'doc'; id: string }
    | { name: 'settings' };

function parseHash(): Route {
    const rawHash = location.hash || '#/library';
    const [hashPath] = rawHash.split('?');
    const path = hashPath.replace(/^#/, '');
    const parts = path.split('/').filter(Boolean);

    if (parts[0] === 'scan') return {name: 'scan'};
    if (parts[0] === 'settings') return {name: 'settings'};
    if (parts[0] === 'doc' && parts[1]) return {name: 'doc', id: decodeURIComponent(parts[1])};
    return {name: 'library'};
}

type Fatal = { message: string; detail?: string };
const STORAGE_BANNER_DISMISS_KEY = 'sahifah.storageBanner.dismissed';
const PWA_UPDATE_BANNER_DISMISS_KEY = 'sahifah.pwaUpdateBanner.dismissed';

@customElement('app-root')
export class AppRoot extends LitElement {
    @state() private _isLoading = true;
    @state() private _isLocked = true;

    createRenderRoot() {
        return this;
    }

    @state() private route: Route = parseHash();
    @state() private fatal: Fatal | null = null;
    @state() private persist: PersistenceStatus | null = null;
    @state() private resetting = false;
    @state() private hasStorageRisk = false;
    @state() private hidePersistBanner = false;
    // The warning about the browser deleting documents is only shown when there is one to lose.
    @state() private hasDocs = false;
    @state() private scanStage: ScanStage = 'idle';
    @state() private hasPwaUpdate = false;
    @state() private hidePwaUpdateBanner = false;
    private pwaApplyUpdate: (() => void) | null = null;
    private _wasOpen = false; // the app's screens were shown at least once since start
    private _backListener: {remove(): Promise<void>} | null = null;
    private _shareListener: {remove(): Promise<void>} | null = null;
    private _sharePending = false; // photos shared by another app wait to be opened
    private _shareBusy = false;
    private _shareAgain = false; // a share arrived while another was being opened

    connectedCallback(): void {
        super.connectedCallback();

        // 1. Initial Check
        this._checkAuth();

        // Temporary share and backup copies left by an earlier run (the app closed while a
        // share sheet was open). Nothing is in progress yet, so this is safe now.
        void sweepTempFiles();
        // Deletes whose Undo time ended while the app was closed.
        void purgeDeleted();
        // Screenshots blocked only when App Lock is on (Android).
        void settings.get().then((s) => syncPrivacyScreen(s.requireAuth));

        // 2. Listen for App Resume
        App.addListener('appStateChange', async (state) => {
            if (state.isActive) {
                AuthService.endExternalActions();
                if (AuthService.isPrompting) return;

                const prefs = await settings.get();
                if (prefs.requireAuth) {
                    const isAuth = await AuthService.isAuthenticated();
                    if (!isAuth) {
                        this._isLocked = true;
                        this.requestUpdate();
                        void this._triggerNativeUnlock();
                    }
                }
            } else {
                AuthService.lock();
            }
        });

        void listenToBackButton(() => this._isLocked).then((h) => this._backListener = h);
        // Share to Lens: photos shared at start, or while Lens is running.
        void listenToShares(this._onShared).then((h) => this._shareListener = h);
        if (Capacitor.isNativePlatform()) this._onShared();

        window.addEventListener('hashchange', this._onHash);
        window.addEventListener('sahifah-locale-changed', this._onLocaleChanged as EventListener);
        window.addEventListener('error', this._onGlobalError);
        window.addEventListener('unhandledrejection', this._onUnhandled);
        document.addEventListener('visibilitychange', this._onVisibilityChange);

        if (!location.hash) location.hash = '#/library';
        this._hashBefore = location.hash;
        this.updateSeoMeta();
        this.hasStorageRisk = hasIndexLossRiskFlag();
        this.hidePersistBanner = localStorage.getItem(STORAGE_BANNER_DISMISS_KEY) === '1';
        this.hidePwaUpdateBanner = localStorage.getItem(PWA_UPDATE_BANNER_DISMISS_KEY) === '1';
        window.addEventListener('sahifah:pwa-update-available', this._onPwaUpdateAvailable as EventListener);

        void this._checkHasDocs();
        void (async () => {
            try {
                this.persist = await getPersistenceStatus();
            } catch {
                this.persist = null;
            }
        })();

        const runGC = async () => {
            try {
                // Checks first that the list of documents is not lost (see opfs-gc.ts).
                const cleaned = await garbageCollectOpfsDocs();
                if (cleaned > 0) {
                    showToast(t('storage.audit.auto_cleaned', {count: cleaned}), 'info');
                }
            } catch {
            }
        };

        // EXPOSE FOR E2E TESTING
        (window as any).triggerStorageAudit = () => runGC();

        const runWarmup = async () => {
            if (location.hash.includes('scan')) return;
            const prefs = await settings.get();
            try {
                const {warmupOcr} = await import('../lib/ocr');
                await warmupOcr(prefs.ocrLang || 'ara+eng');
                // Pages whose text was never read (app closed mid-OCR, older backup, rebuilt index).
                await new ScanRepo().resumePendingOcr();
            } catch (e) {
            }
        };

        const runHealthProbe = async () => {
            try {
                const report = await runStorageHealthProbe();
                this.hasStorageRisk = report.possibleIndexLoss;
            } catch {
            }
        };

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const ric = (window as any).requestIdleCallback;
        if (typeof ric === 'function') {
            ric(() => void runHealthProbe(), {timeout: 2000});
            ric(() => void runGC(), {timeout: 4500});
            ric(() => void runWarmup(), {timeout: 10000});
        } else {
            setTimeout(() => void runHealthProbe(), 800);
            setTimeout(() => void runGC(), 1200);
            setTimeout(() => void runWarmup(), 3000);
        }
    }

    private async _checkAuth() {
        try {
            const isAuth = await AuthService.isAuthenticated();
            this._isLocked = !isAuth;

            if (this._isLocked) {
                void this._triggerNativeUnlock();
            }
        } catch (e) {
            console.error("Auth check failed", e);
            this._isLocked = true;
        } finally {
            this._isLoading = false;
        }
    }

    private async _triggerNativeUnlock() {
        if (!Capacitor.isNativePlatform()) return;

        // Use the GLOBAL guard from the service
        if (AuthService.isPrompting) return;

        try {
            if (!(await AuthService.canUnlock())) return;

            // AuthService.promptAuth() now manages its own 'isPrompting' promise
            const success = await AuthService.promptAuth();

            if (success) {
                this._isLocked = false;
                this.requestUpdate();
                console.log("AppRoot: Unlocked successfully via Native Biometrics");
            }
        } catch (e) {
            console.log('Native unlock failed', e);
        }
    }

    disconnectedCallback(): void {
        void this._backListener?.remove();
        void this._shareListener?.remove();
        window.removeEventListener('hashchange', this._onHash);
        window.removeEventListener('sahifah-locale-changed', this._onLocaleChanged as EventListener);
        window.removeEventListener('error', this._onGlobalError);
        window.removeEventListener('unhandledrejection', this._onUnhandled);
        document.removeEventListener('visibilitychange', this._onVisibilityChange);
        window.removeEventListener('sahifah:pwa-update-available', this._onPwaUpdateAvailable as EventListener);
        App.removeAllListeners();
        super.disconnectedCallback();
    }

    protected performUpdate(): void {
        try {
            super.performUpdate();
        } catch (e) {
            const err = e as Error;
            this.fatal = {message: err?.message ?? t('errors.render'), detail: err?.stack};
        }
    }

    private _hashBefore = '';

    private _onHash = () => {
        if (isRestoring()) {
            // A restore that replaces the library must not run behind another screen: a page
            // saved there would be lost (Jan 2027).
            if (location.hash !== this._hashBefore) history.replaceState(null, '', this._hashBefore);
            return;
        }
        this._hashBefore = location.hash;
        this.route = parseHash();
        void this._checkHasDocs();
        if (this.route.name !== 'scan') this.scanStage = 'idle';
        this.updateSeoMeta();
    };

    protected updated(changed: Map<string, unknown>) {
        // Unlocked: photos shared while Lens was locked can open now.
        if (changed.has('_isLocked') && !this._isLocked) void this._openShared();
    }

    private _onShared = () => {
        this._sharePending = true;
        if (this._shareBusy) this._shareAgain = true;
        void this._openShared();
    };

    /**
     * Share to Lens. Photos another app shared open as a new scan, but never before the
     * unlock when App Lock is on: until then only their addresses are held.
     */
    private async _openShared() {
        if (!this._sharePending || this._shareBusy || this._isLocked) return;
        this._shareBusy = true;
        try {
            // The lock of a return to the app is set a moment after the share arrives:
            // ask the lock itself, not the screen.
            if (!(await AuthService.isAuthenticated())) return;
            this._sharePending = false;
            const shared = await takeSharedPhotos();
            if (!shared) return;
            const scan = this.querySelector('scan-page') as (HTMLElement & {openPending(): Promise<void>; importing: boolean}) | null;
            if (isRestoring() || scan?.importing) {
                showToast(t('share_in.still_working'), 'info', 6000);
                return;
            }
            const doc = this.querySelector('doc-page') as (HTMLElement & {hasUnsavedText: boolean}) | null;
            if (this.querySelector('page-editor') || doc?.hasUnsavedText) {
                // A page is open in the editor, or a text is being corrected: it is not thrown
                // away for the shared photo.
                showToast(t('share_in.finish_first'), 'info', 6000);
                return;
            }
            if (shared.tooMany > 0) showToast(t('share_in.too_many', {count: shared.tooMany, max: MAX_PAGES_PER_BATCH}), 'error', 8000);
            else if (shared.refused > 0) showToast(t('share_in.photos_only'), 'error', 6000);
            else if (shared.unread > 0 && shared.files.length === 0) showToast(t('share_in.unreadable'), 'error', 6000);
            if (shared.files.length === 0) return;
            setPendingImport(shared.files, shared.unread);
            if (scan) await scan.openPending();
            else location.hash = '#/scan?new=1';
        } catch (e) {
            console.warn('Shared photos could not be opened', e);
        } finally {
            this._shareBusy = false;
            if (this._shareAgain) {
                this._shareAgain = false;
                void this._openShared();
            }
        }
    }

    private async _checkHasDocs() {
        if (Capacitor.isNativePlatform() || this.hasDocs) return;
        try {
            this.hasDocs = (await db.docs.count()) > 0;
        } catch {
            // The list could not be read: say nothing.
        }
    }

    private _onLocaleChanged = () => {
        this.updateSeoMeta();
        this.requestUpdate();
    };

    private updateSeoMeta(): void {
        if (typeof document === 'undefined') return;
        const pageTitle = t('seo.page_title');
        const description = t('seo.default_description');
        const keywords = t('seo.keywords');
        const locale = t('seo.locale');
        const localeAlt = t('seo.locale_alt');
        const ogUrl = this.canonicalUrl();
        this.setCanonical(ogUrl);

        document.title = pageTitle;
        this.setMetaByName('description', description);
        this.setMetaByName('keywords', keywords);
        this.setMetaByProperty('og:site_name', t('seo.app_name'));
        this.setMetaByProperty('og:title', pageTitle);
        this.setMetaByProperty('og:description', description);
        this.setMetaByProperty('og:locale', locale);
        this.setMetaByProperty('og:locale:alternate', localeAlt);
        this.setMetaByProperty('og:url', ogUrl);
        this.setMetaByName('twitter:title', pageTitle);
        this.setMetaByName('twitter:description', description);
    }

    /**
     * The page's own address for search engines: the home page, or the home page in the
     * language its address names (/?lang=ar). Each language is then a page of its own, as
     * public/sitemap.xml lists them. Hash routes are not separate pages.
     */
    private canonicalUrl(): string {
        const home = 'https://lens.open-waqf.org/';
        try {
            const lang = new URLSearchParams(window.location.search).get('lang');
            return lang && lang === i18n.getLocale() && lang !== 'en' ? `${home}?lang=${lang}` : home;
        } catch {
            return home;
        }
    }

    private setCanonical(href: string): void {
        let el = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
        if (!el) {
            el = document.createElement('link');
            el.setAttribute('rel', 'canonical');
            document.head.appendChild(el);
        }
        el.setAttribute('href', href);
    }

    private setMetaByName(name: string, content: string): void {
        let el = document.querySelector(`meta[name="${name}"]`) as HTMLMetaElement | null;
        if (!el) {
            el = document.createElement('meta');
            el.setAttribute('name', name);
            document.head.appendChild(el);
        }
        el.setAttribute('content', content);
    }

    private setMetaByProperty(prop: string, content: string): void {
        let el = document.querySelector(`meta[property="${prop}"]`) as HTMLMetaElement | null;
        if (!el) {
            el = document.createElement('meta');
            el.setAttribute('property', prop);
            document.head.appendChild(el);
        }
        el.setAttribute('content', content);
    }

    private _onScanStageChange = (ev: CustomEvent<{ stage: ScanStage }>) => {
        this.scanStage = ev.detail.stage;
    };

    private _onGlobalError = (ev: Event) => {
        const e = ev as ErrorEvent;
        if (e.message?.includes('ResizeObserver')) return;
        // A screen is showing: one failed tap must not cover it with a page that offers to
        // erase everything. That page is only for an app that cannot show anything (Dec 2026).
        if (this.querySelector('library-page, scan-page, doc-page, settings-page, auth-lock')) {
            console.error('Script error', e.error ?? e.message);
            showToast(t('errors.background'), 'error');
            return;
        }
        this.fatal = {message: e.message || t('errors.generic'), detail: e.error?.stack};
    };

    // A promise that failed in the background (a plugin call, a cancelled share) is not a
    // crash: the screen keeps working. Before Nov 2026 it opened the full-screen error page,
    // which offers to erase everything. Render errors and script errors still do.
    private _onUnhandled = (ev: PromiseRejectionEvent) => {
        console.error('Unhandled rejection', ev.reason);
        ev.preventDefault();
        showToast(t('errors.background'), 'error');
    };

    private _onVisibilityChange = () => {
        if (document.visibilityState === 'hidden') {
            AuthService.lock();
        } else {
            AuthService.endExternalActions();
        }
    };

    private _onPwaUpdateAvailable = (ev: CustomEvent<{ applyUpdate?: () => void }>) => {
        this.hasPwaUpdate = true;
        this.hidePwaUpdateBanner = false;
        this.pwaApplyUpdate = typeof ev.detail?.applyUpdate === 'function' ? ev.detail.applyUpdate : null;
    };

    private async resetAndReload(): Promise<void> {
        const ok = await ConfirmModal.ask({
            title: t('settings.factory_reset_title'),
            description: t('settings.factory_reset_body'),
            confirm: t('settings.factory_reset_confirm'),
            destructive: true
        });

        if (!ok) return;

        this.resetting = true;
        try {
            await resetAllStorage();
            location.reload();
        } catch (e) {
            showToast(t('settings.nuke_failed', {error: String(e)}), 'error');
            this.resetting = false;
        }
    }

    private renderFatal() {
        if (!this.fatal) return null;
        return html`
            <div class="fixed inset-0 z-[9999] bg-slate-950 flex flex-col items-center justify-center p-6 text-center space-y-6">
                <div class="p-4 rounded-full bg-red-900/20 text-red-500">
                    <svg class="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path>
                    </svg>
                </div>
                <div class="space-y-2">
                    <h1 class="text-xl font-bold text-slate-100">${t('app.fatal_title')}</h1>
                    <div class="text-xs text-red-400 bg-black/50 p-4 rounded-lg overflow-x-auto max-w-sm mx-auto text-start whitespace-pre-wrap max-h-48">
                        ${this.fatal.message} ${this.fatal.detail || ''}
                    </div>
                </div>
                <button class="w-full max-w-xs py-3 rounded-xl bg-emerald-700 text-white font-bold"
                        @click=${() => location.reload()}>${t('app.reload')}
                </button>
                <button class="w-full max-w-xs py-3 rounded-xl bg-slate-900 text-red-400 text-sm"
                        ?disabled=${this.resetting} @click=${() => this.resetAndReload()}>
                    ${this.resetting ? t('settings.erasing') : t('app.factory_reset')}
                </button>
            </div>
        `;
    }

    private renderPersistenceBanner() {
        if (Capacitor.isNativePlatform()) return null;
        if (this.hidePersistBanner) return null;
        const p = this.persist;
        if (!p || !p.supported || p.persisted || !this.hasDocs) return null;
        return html`
            <div class="mb-4 p-3 rounded-xl border border-amber-900 bg-amber-950/40 text-amber-100 flex items-start justify-between gap-3">
                <div class="min-w-0">
                    <div class="text-sm font-medium">${t('storage.banner.title')}</div>
                    <div class="text-xs text-amber-200/80">${t('storage.banner.body')}</div>
                </div>
                <div class="shrink-0 flex items-center gap-2">
                    <a class="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 hover:bg-slate-800 text-sm"
                       href="#/settings">${t('storage.banner.settings')}</a>
                    <button class="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 hover:bg-slate-800 text-sm"
                            data-testid="dismiss-storage-banner"
                            @click=${() => {
                                this.hidePersistBanner = true;
                                localStorage.setItem(STORAGE_BANNER_DISMISS_KEY, '1');
                            }}>
                        ${t('storage.banner.dismiss')}
                    </button>
                </div>
            </div>
        `;
    }

    private renderStorageRiskBanner() {
        if (!this.hasStorageRisk) return null;
        return html`
            <div class="mb-4 p-3 rounded-xl border border-red-900 bg-red-950/40 text-red-100 flex items-start justify-between gap-3">
                <div class="min-w-0">
                    <div class="text-sm font-medium">${t('storage.risk.title')}</div>
                    <div class="text-xs text-red-200/80">${t('storage.risk.body')}</div>
                </div>
                <a class="shrink-0 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 hover:bg-slate-800 text-sm"
                   href="#/settings?repair=1">${t('storage.risk.recover')}</a>
            </div>
        `;
    }

    private renderPwaUpdateBanner() {
        if (Capacitor.isNativePlatform()) return null;
        if (!this.hasPwaUpdate || this.hidePwaUpdateBanner) return null;
        if (this.route.name === 'scan' && (this.scanStage === 'camera' || this.scanStage === 'edit')) return null;
        return html`
            <div class="mb-4 p-3 rounded-xl border border-emerald-900 bg-emerald-950/30 text-emerald-100 flex items-start justify-between gap-3">
                <div class="min-w-0">
                    <div class="text-sm font-medium">${t('app.update_title')}</div>
                    <div class="text-xs text-emerald-200/80">${t('app.update_body')}</div>
                </div>
                <div class="shrink-0 flex items-center gap-2">
                    <button class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-slate-950 text-sm font-semibold"
                            @click=${() => {
                                this.hasPwaUpdate = false;
                                this.hidePwaUpdateBanner = false;
                                const apply = this.pwaApplyUpdate;
                                this.pwaApplyUpdate = null;
                                if (apply) apply();
                                else location.reload();
                            }}>
                        ${t('app.update_now')}
                    </button>
                    <button class="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 hover:bg-slate-800 text-sm"
                            @click=${() => {
                                this.hidePwaUpdateBanner = true;
                                localStorage.setItem(PWA_UPDATE_BANNER_DISMISS_KEY, '1');
                            }}>
                        ${t('app.update_later')}
                    </button>
                </div>
            </div>
        `;
    }

    render() {
        if (this._isLoading) {
            return html`
                <div class="fixed inset-0 z-[9999] bg-slate-950 flex flex-col items-center justify-center space-y-8">
                    <div class="w-24 h-24 bg-slate-900 rounded-3xl flex items-center justify-center shadow-2xl shadow-emerald-900/20 animate-pulse">
                        <svg class="w-12 h-12 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                  d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"></path>
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                  d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"></path>
                        </svg>
                    </div>
                </div>
            `;
        }

        const lock = this._isLocked ? html`
            <auth-lock @unlocked=${() => {
                this._isLocked = false;
                this.requestUpdate();
            }}></auth-lock>` : null;
        // At start nothing is drawn behind the lock. A lock that comes later (the app was
        // left and opened again) covers the screen and keeps it: before Dec 2026 the screen
        // was thrown away, and a page being edited was lost with it (seen on a phone).
        if (this._isLocked && !this._wasOpen) return lock;
        this._wasOpen = true;

        // The lock first: the error screen can erase everything (Jan 2027).
        if (this.fatal) return lock ?? this.renderFatal();

        const r = this.route;
        const showNav = r.name !== 'doc' && !(r.name === 'scan' && this.scanStage === 'edit');

        return html`
            ${lock}
            <div class="min-h-dvh flex flex-col bg-slate-950" ?inert=${this._isLocked} style=${this._isLocked ? 'visibility:hidden' : ''}>
                <main class="flex-1 w-full max-w-7xl mx-auto pl-[calc(env(safe-area-inset-left)+1rem)] pr-[calc(env(safe-area-inset-right)+1rem)] pt-[env(safe-area-inset-top)] pb-28 relative">
                    ${this.renderStorageRiskBanner()}
                    ${this.renderPersistenceBanner()}
                    ${this.renderPwaUpdateBanner()}
                    ${r.name === 'library' ? html`
                        <library-page></library-page>` : null}
                    ${r.name === 'scan' ? html`
                        <scan-page @scan-stage-change=${this._onScanStageChange}></scan-page>` : null}
                    ${r.name === 'doc' ? html`
                        <doc-page .docId=${r.id}></doc-page>` : null}
                    ${r.name === 'settings' ? html`
                        <settings-page></settings-page>` : null}
                </main>
                ${showNav ? html`
                    <nav class="fixed bottom-0 left-0 right-0 z-50 safe-x bg-slate-950/90 backdrop-blur-md border-t border-slate-800 pb-[env(safe-area-inset-bottom)]">
                        <div class="max-w-7xl mx-auto flex items-center justify-around h-16 px-2">
                            <a href="#/library"
                               class="flex flex-col items-center gap-1 w-16 py-1 ${r.name === 'library' ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-300'} transition-colors">
                                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                          d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"></path>
                                </svg>
                                <span class="text-xs font-medium">${t('nav.library')}</span>
                            </a>
                            <a id="MainScanBtn" href="#/scan?new=1&scan=1"
                               aria-label=${t('nav.new_scan')}
                               class="flex flex-col items-center justify-center -mt-6 p-1 rounded-full bg-slate-950 border-4 border-slate-950 relative group">
                                <div class="w-14 h-14 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center shadow-lg shadow-emerald-500/20 group-active:scale-95 transition-transform">
                                    <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                              d="M12 4v16m8-8H4"></path>
                                    </svg>
                                </div>
                            </a>
                            <a href="#/settings"
                               class="flex flex-col items-center gap-1 w-16 py-1 ${r.name === 'settings' ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-300'} transition-colors">
                                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                          d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"></path>
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                          d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
                                </svg>
                                <span class="text-xs font-medium">${t('nav.settings')}</span>
                            </a>
                        </div>
                    </nav>
                ` : null}
            </div>
            <toast-notification ?shifted=${showNav}></toast-notification>
        `;
    }
}
