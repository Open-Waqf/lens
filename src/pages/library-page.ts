import {html, LitElement, type TemplateResult} from 'lit';
import {customElement, query, state} from 'lit/decorators.js';
import {repeat} from 'lit/directives/repeat.js';
import {live} from 'lit/directives/live.js';

import {db} from '../services/db';
import type {DocRecord} from '../domain/types';
import {ScanRepo} from './scan/scan-repo';
import {bytesToBlob} from '../lib/bytes';
import {detectImageMime} from '../lib/image/mime';
import {ConfirmModal} from '../components/confirm-modal';
import {ocrQueue} from '../services/ocr-queue';
import {haptics} from "../services/haptics";
import {ImpactStyle} from "@capacitor/haptics";
import {showToast} from "../components/toast-notification";
import {i18n, t} from '../lib/i18n';
import {PLAY_URL, showPlayLink} from '../services/play-link';
import {pruneSeenDocs} from '../services/seen-docs';
import {deleteWithUndo, LIBRARY_CHANGED} from '../services/pending-delete';
import {onBack} from '../services/back-button';

// Trimmed in Nov 2026 to what most people use: one list view, folders, search. Tags, notes
// and merging documents are no longer shown or edited. Their stored values stay in the
// database and in backups, and search still finds them, so nothing a user saved is lost.
@customElement('library-page')
export class LibraryPage extends LitElement {
    createRenderRoot() {
        return this;
    }

    @state() private ocrActiveCount = 0;
    private repo = new ScanRepo();

    // Data State
    private allDocsSource: DocRecord[] = []; // Full database dump
    @state() private visibleDocs: DocRecord[] = []; // Currently rendered subset
    @state() private visibleLimit = 20; // Pagination limit

    @state() private query = '';
    @state() private thumbnails = new Map<string, string>();

    @state() private selectionMode = false;
    @state() private selectedIds = new Set<string>();

    @state() private groupByFolder = false;

    @state() private loading = true;

    private longPressTimer: any = null;

    // Highlight logic
    @state() private highlightDocId: string | null = null;

    // Infinite Scroll
    private loadMoreObserver: IntersectionObserver | null = null;
    @query('#load-more-sentinel') private sentinel!: HTMLElement;

    private _onOcrChange = () => {
        const before = this.ocrActiveCount;
        this.ocrActiveCount = ocrQueue.activeCount;
        // OCR finished: titles made from the text (E3) and search snippets change.
        if (this.ocrActiveCount < before) void this.loadDocs();
    };

    private _onLibraryChanged = () => void this.loadDocs();

    private removeBackHandler: (() => void) | null = null;

    private closeLayer = (): boolean => {
        if (this.selectionMode) this.toggleSelectionMode();
        else if (this.query) {
            this.query = '';
            this.visibleLimit = 20;
            this.applyFilters();
        } else return false;
        return true;
    };

    async connectedCallback() {
        super.connectedCallback();
        this.removeBackHandler = onBack(this.closeLayer);
        ocrQueue.addEventListener('change', this._onOcrChange);
        window.addEventListener(LIBRARY_CHANGED, this._onLibraryChanged);
        this.ocrActiveCount = ocrQueue.activeCount;

        // Check for new doc highlight
        const justSaved = sessionStorage.getItem('sahifah.justSavedDocId');
        if (justSaved) {
            this.highlightDocId = justSaved;
            sessionStorage.removeItem('sahifah.justSavedDocId');
            setTimeout(() => {
                this.highlightDocId = null;
            }, 3000);
        }

        await this.loadDocs();
        this.setupIntersectionObserver();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.removeBackHandler?.();
        for (const url of this.thumbnails.values()) URL.revokeObjectURL(url);
        ocrQueue.removeEventListener('change', this._onOcrChange);
        window.removeEventListener(LIBRARY_CHANGED, this._onLibraryChanged);
        this.loadMoreObserver?.disconnect();
        this.selectionMode = false;
        this.selectedIds = new Set();
    }

    private setupIntersectionObserver() {
        this.loadMoreObserver = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting) {
                this.loadMore();
            }
        }, {rootMargin: '200px'});
    }

    protected updated(_changedProperties: Map<string, any>) {
        if (this.sentinel && this.loadMoreObserver) {
            this.loadMoreObserver.observe(this.sentinel);
        }
    }

    private async loadDocs() {
        // The skeleton only before the first list. Later loads (OCR done, a delete undone)
        // change the list in place: a flash of placeholders made taps land on nothing (Nov 2026).
        if (this.allDocsSource.length === 0) this.loading = true;
        try {

            this.allDocsSource = (await db.docs.orderBy('updatedAt').reverse().toArray()).filter(d => !d.deletedAt);
            pruneSeenDocs(this.allDocsSource.map(d => d.id));
            this.applyFilters();
        } finally {
            this.loading = false; // Stop loading
        }
    }

    private applyFilters() {
        let list = this.allDocsSource;

        // 2. Search Query
        const q = this.query.trim().toLowerCase();
        if (q) {
            list = list.filter(d => {
                if (d.title.toLowerCase().includes(q)) return true;
                if (d.tags.some(t => t.toLowerCase().includes(q))) return true;
                if (d.searchIndex && d.searchIndex.toLowerCase().includes(q)) return true;
                if (d.notes && d.notes.toLowerCase().includes(q)) return true;
                if (d.folder && d.folder.toLowerCase().includes(q)) return true;
                return false;
            });
        }

        // 3. Paginate
        this.visibleDocs = list.slice(0, this.visibleLimit);

        // 4. Load Thumbnails for visible only
        this.loadThumbnails(this.visibleDocs);
    }

    private loadMore() {
        const currentLen = this.visibleDocs.length;
        // Recompute filtered length for pagination; this O(n) pass is acceptable for <=1k docs.
        let filteredTotal = this.allDocsSource;
        if (this.query.trim()) {
            const q = this.query.trim().toLowerCase();
            filteredTotal = filteredTotal.filter(d =>
                d.title.toLowerCase().includes(q) ||
                d.searchIndex?.toLowerCase().includes(q) ||
                d.tags.some(t => t.toLowerCase().includes(q)) ||
                d.notes?.toLowerCase().includes(q) ||
                d.folder?.toLowerCase().includes(q)
            );
        }

        if (currentLen >= filteredTotal.length) return;

        this.visibleLimit += 20;
        this.applyFilters();
    }

    private async loadThumbnails(docs: DocRecord[]) {
        for (const doc of docs) {
            if (this.thumbnails.has(doc.id)) continue;

            // Only load if not already loaded
            const strip = await this.repo.getDocStrip(doc.id, 1, 'start'); // the cover is the first page
            if (strip?.items[0]) {
                const bytes = strip.items[0].thumbBytes;
                const blob = bytesToBlob(bytes, detectImageMime(bytes));
                const url = URL.createObjectURL(blob);
                this.thumbnails.set(doc.id, url);
                this.requestUpdate(); // Update UI as thumbs arrive
            }
        }
    }

    private onSearchInput(e: InputEvent) {
        this.query = (e.target as HTMLInputElement).value;
        this.visibleLimit = 20; // Reset pagination on search
        this.applyFilters();
    }

    private toggleSelectionMode() {
        this.selectionMode = !this.selectionMode;
        this.selectedIds = new Set();
    }

    private toggleSelection(id: string) {
        const next = new Set(this.selectedIds);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        this.selectedIds = next;
    }

    private async deleteSelected() {
        const ids = [...this.selectedIds];
        if (ids.length === 0) return;
        this.selectedIds = new Set();
        this.selectionMode = false;
        await deleteWithUndo('doc', ids); // hides them now; Undo in the toast
    }

    private get groupedDocs() {
        const flatList = this.visibleDocs;
        if (!this.groupByFolder) return {[t('library.all_docs')]: flatList};

        const groups: Record<string, DocRecord[]> = {};
        for (const doc of flatList) {
            const folder = doc.folder || t('library.unsorted');
            if (!groups[folder]) groups[folder] = [];
            groups[folder].push(doc);
        }
        return groups;
    }

    // --- RENDER HELPERS ---

    private getSearchSnippet(fullText: string | undefined, query: string): TemplateResult | null {
        if (!fullText || !query) return null;

        const q = query.trim().toLowerCase();
        if (!q) return null;

        const lowerText = fullText.toLowerCase();
        const idx = lowerText.indexOf(q);

        if (idx === -1) return null;

        // Aim for ~80 chars total context (40 before, 40 after)
        const contextLen = 40;
        let start = Math.max(0, idx - contextLen);
        let end = Math.min(fullText.length, idx + q.length + contextLen);

        // Try to snap to word boundaries
        if (start > 0) {
            const firstSpace = fullText.indexOf(' ', start);
            if (firstSpace !== -1 && firstSpace < idx) {
                start = firstSpace + 1;
            }
        }
        if (end < fullText.length) {
            const lastSpace = fullText.lastIndexOf(' ', end);
            if (lastSpace !== -1 && lastSpace > idx + q.length) {
                end = lastSpace;
            }
        }

        let snippet = fullText.substring(start, end).trim();
        if (start > 0) snippet = '...' + snippet;
        if (end < fullText.length) snippet = snippet + '...';

        // Highlight match case-insensitively
        // Escape regex special chars in query
        const escapedQuery = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        // The text comes from scanned pages: always shown as text, never as HTML. Splitting
        // on a group keeps the matches, at the odd positions.
        const parts = snippet.split(new RegExp(`(${escapedQuery})`, 'gi'));
        return html`${parts.map((part, i) => i % 2
                ? html`<b class="text-emerald-400 bg-emerald-950/50 px-0.5 rounded">${part}</b>` : part)}`;
    }

    private async moveSelectedToFolder() {
        // FIX: Instead of 'suggestions', we list folders in the description
        const folders = Array.from(new Set(this.allDocsSource.map(d => d.folder).filter(Boolean))) as string[];
        const folderList = folders.length > 0 ? `\n\n${t('library.existing_folders', {folders: folders.join(', ')})}` : '';

        const folderName = await ConfirmModal.prompt({
            title: t('library.move_to_folder'),
            description: t('library.enter_folder_name') + folderList,
            placeholder: t('library.move_to_folder_placeholder'),
            confirm: t('library.move_confirm')
        });

        if (folderName === null) return;

        const finalFolder = folderName.trim() || null;

        for (const id of this.selectedIds) {
            await db.docs.update(id, {folder: finalFolder, updatedAt: Date.now()});
        }

        this.selectionMode = false;
        this.selectedIds = new Set();
        await this.loadDocs();
        void haptics.impact(ImpactStyle.Light);
        showToast(t('library.moved_to', {folder: finalFolder || t('library.unsorted')}), 'success');
    }

    private async onDeleteFolder(folderName: string) {
        if (folderName === t('library.unsorted')) return;

        const ok = await ConfirmModal.ask({
            title: t('library.delete_folder_title'),
            description: t('library.delete_folder_body', {folder: folderName}),
            confirm: t('common.unsort'),
            destructive: false
        });

        if (!ok) return;

        await this.repo.deleteFolder(folderName);
        await this.loadDocs();
        void haptics.impact(ImpactStyle.Medium);
        showToast(t('library.folder_removed', {folder: folderName}), 'info');
    }

    private renderSafetyPrompt() {
        const lastBackup = localStorage.getItem('sahifah.lastBackup');
        if (lastBackup || this.allDocsSource.length < 5) return null;

        return html`
            <div class="mx-1 p-4 rounded-xl bg-gradient-to-br from-amber-900/40 to-slate-900 border border-amber-900/50 space-y-2 mb-4">
                <div class="flex items-center gap-2 text-amber-400 font-bold text-sm">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path>
                    </svg>
                    ${t('library.protect_data')}
                </div>
                <p class="text-xs text-slate-300">
                    ${t('library.protect_body', {count: this.allDocsSource.length})}
                </p>
                <button @click=${() => location.hash = '#/settings'}
                        class="text-xs font-bold text-amber-400 hover:underline">
                    ${t('library.create_backup')}
                </button>
            </div>
        `;
    }

    private renderSkeleton() {
        return html`
            <div class="flex flex-col gap-2 p-2 rounded-xl bg-slate-900/50 border border-slate-800/50">
                <div class="aspect-[3/4] bg-slate-800 rounded-lg w-full animate-pulse"></div>

                <div class="space-y-2 mt-1">
                    <div class="h-3 bg-slate-800 rounded w-3/4 animate-pulse"></div>
                    <div class="h-2 bg-slate-800/60 rounded w-1/2 animate-pulse"></div>
                </div>
            </div>
        `;
    }

    render() {
        const groups = this.groupedDocs;
        const hasDocs = this.visibleDocs.length > 0;
        const isSearchEmpty = !hasDocs && this.query;
        const isLibraryEmpty = !hasDocs && !this.query && this.allDocsSource.length === 0;

        return html`
            <div class="space-y-4 pb-4">
                ${this.renderHeader()}
                ${this.renderSafetyPrompt()}

                ${isLibraryEmpty && !this.loading
                        ? this.renderEmptyState()
                        : isSearchEmpty && !this.loading
                                ? this.renderNoSearchResults()
                                : html`
                                    <div class="space-y-8 min-h-[50vh]">
                                        ${this.loading
                                                ? html`
                                                    <div class="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3">
                                                        ${[...Array(10)].map(() => this.renderSkeleton())}
                                                    </div>`
                                                : Object.entries(groups).map(([folderName, docs]) =>
                                                        this.renderFolderGroup(folderName, docs)
                                                )
                                        }
                                        <div id="load-more-sentinel" class="h-10 w-full"></div>
                                    </div>
                                `
                }
            </div>
        `;
    }

    private renderNoResultsText() {
        const mark = '\u0000';
        const [before, after] = t('library.no_results', {query: mark}).split(mark);
        return html`${before}<b>${this.query}</b>${after}`;
    }

    private renderNoSearchResults() {
        return html`
            <div class="flex flex-col items-center justify-center py-20 text-center space-y-4">
                <div class="p-4 rounded-full bg-slate-900/50 text-slate-400">
                    <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
                    </svg>
                </div>
                <div class="text-slate-400">${this.renderNoResultsText()}</div>
                <button class="text-emerald-400 text-sm font-bold hover:underline"
                        @click=${() => {
                            this.query = '';
                            this.applyFilters();
                        }}>
                    ${t('library.clear_filters')}
                </button>
            </div>
        `;
    }

    private renderHeader() {
        const activeTitles = ocrQueue.activeTitles;
        const currentTask = activeTitles.length > 0 ? activeTitles[0] : null;

        return html`
            <div class="sticky top-0 bg-slate-950/90 backdrop-blur-md pt-4 pb-2 z-10 space-y-3">
                <div class="flex items-center justify-between gap-3">
                    <div class="flex items-center gap-3">
                        <h1 class="text-2xl font-bold text-slate-100">${t('library.title')}</h1>
                        ${this.ocrActiveCount > 0 ? html`
                            <div class="flex items-center gap-2 px-2 py-1 rounded-lg bg-emerald-950/40 border border-emerald-900/30 max-w-[180px]">
                                <div class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></div>
                                <div class="flex flex-col min-w-0">
                                    <span class="text-[9px] font-bold text-emerald-500 uppercase leading-none">${t('library.analyzing')}</span>
                                    <span class="text-[10px] text-emerald-200 truncate font-medium">
                                        ${currentTask || t('library.analyzing_docs')}
                                    </span>
                                </div>
                            </div>
                        ` : null}
                    </div>
                    <div class="flex items-center gap-1">
                        ${this.renderActionButtons()}
                    </div>
                </div>

                <div class="relative">
                    <input
                            type="text"
                            class="w-full bg-slate-900 border border-slate-800 rounded-xl py-3 pl-10 pr-4 text-slate-100 placeholder-slate-400 focus:outline-none focus:border-emerald-600 transition-colors"
                            placeholder="${t('library.search_placeholder')}"
                            .value=${live(this.query)}
                            @input=${this.onSearchInput}
                    >
                    <svg class="w-5 h-5 text-slate-400 absolute left-3 top-3.5" fill="none" stroke="currentColor"
                         viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
                    </svg>
                </div>

            </div>
        `;
    }

    private renderActionButtons() {
        return html`
            ${this.selectionMode ? html`
                <button class="p-2 rounded-full hover:bg-slate-800 text-slate-400"
                        aria-label=${t('library.move_selected')}
                        title=${t('library.move_selected')}
                        @click=${this.moveSelectedToFolder}
                        ?disabled=${this.selectedIds.size === 0}>
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                              d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"></path>
                    </svg>
                </button>
                <button class="px-3 py-1.5 text-xs font-bold text-red-400 bg-red-950/30 rounded-lg border border-red-900/50"
                        @click=${this.deleteSelected}
                        ?disabled=${this.selectedIds.size === 0}>
                    ${t('library.delete_selected_count', {count: this.selectedIds.size})}
                </button>
                <button class="p-2 rounded-full hover:bg-slate-800 text-slate-400"
                        aria-label=${t('common.cancel')}
                        title=${t('common.cancel')}
                        @click=${this.toggleSelectionMode}>
                    ${t('common.cancel')}
                </button>
            ` : html`
                <button class="p-2 rounded-full ${this.groupByFolder ? 'text-emerald-400 bg-emerald-950/30' : 'text-slate-400'}"
                        @click=${() => this.groupByFolder = !this.groupByFolder}
                        aria-label=${t('library.group_by_folder_title')}
                        title=${t('library.group_by_folder_title')}>
                    <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                              d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"></path>
                    </svg>
                </button>
                <button class="p-2 rounded-full hover:bg-slate-800 text-slate-400" @click=${this.toggleSelectionMode}
                        aria-label=${t('library.select_title')}
                        title=${t('library.select_title')}>
                    <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                              d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                    </svg>
                </button>
            `}

        `;
    }

    private renderFolderGroup(folderName: string, docs: DocRecord[]) {
        if (docs.length === 0) return null;

        const gridClass = "grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3";

        return html`
            <div class="space-y-3">
                ${this.groupByFolder ? html`
                    <h2 class="text-xs font-bold text-slate-400 uppercase tracking-widest px-1 flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                            <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                      d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"></path>
                            </svg>
                            ${folderName} (${docs.length})
                        </div>
                        
                        ${folderName !== t('library.unsorted') ? html`
                            <button @click=${() => this.onDeleteFolder(folderName)}
                                    class="p-1 hover:bg-slate-800 rounded transition-colors text-slate-400 hover:text-red-400"
                                    aria-label=${t('library.unsort_folder_title')}
                                    title=${t('library.unsort_folder_title')}>
                                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                                </svg>
                            </button>
                        ` : null}
                    </h2>
                ` : null}

                <div class="grid ${gridClass}">
                    ${repeat(docs, (d) => d.id, (d) => this.renderDocItem(d))}
                </div>
            </div>
        `;
    }

    private renderEmptyState() {
        return html`
            <div class="flex flex-col items-center justify-center min-h-[60vh] text-center p-6 space-y-6 relative">

                <div class="w-32 h-32 bg-slate-900/50 rounded-full flex items-center justify-center border border-slate-800">
                    <svg class="w-12 h-12 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1"
                              d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/>
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1"
                              d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"/>
                    </svg>
                </div>

                <div>
                    <h2 class="text-xl font-bold text-slate-200">${t('library.no_scans')}</h2>
                    <p class="text-sm text-slate-400 max-w-xs mx-auto mt-2">
                        ${t('library.no_scans_body')}
                    </p>
                    ${showPlayLink() ? html`
                    <a href=${PLAY_URL} target="_blank" rel="noopener noreferrer" data-testid="play-link"
                       class="inline-flex items-center min-h-[44px] px-2 text-sm text-emerald-400 underline hover:text-emerald-300">${t('app.get_on_play')}</a>` : null}
                </div>

                <!-- In the flow under the text (not pinned to the bottom), so it never covers the Google Play link. -->
                <div class="animate-bounce text-emerald-500">
                    <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                              d="M19 14l-7 7m0 0l-7-7m7 7V3"></path>
                    </svg>
                </div>
            </div>
        `;
    }

    private renderDocItem(doc: DocRecord) {
        const thumb = this.thumbnails.get(doc.id);
        const date = new Date(doc.updatedAt).toLocaleDateString(i18n.getLocale(), {day: 'numeric', month: 'short'});
        const selected = this.selectedIds.has(doc.id);

        const isHighlight = this.highlightDocId === doc.id;
        const highlightClass = isHighlight ? 'ring-2 ring-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.3)] z-10' : '';

        // Added 'select-none' to prevent text selection while holding
        const baseClasses = "group relative bg-slate-900 border rounded-xl overflow-hidden transition-all cursor-pointer select-none";
        const stateClasses = selected
            ? "border-emerald-500 ring-1 ring-emerald-500/50 bg-emerald-900/10"
            : "border-slate-800 hover:border-slate-700 active:bg-slate-800";

        const layoutClasses = "flex";

        const qTrim = this.query.trim();
        let snippet = this.getSearchSnippet(doc.searchIndex, qTrim);
        if (!snippet && doc.notes) {
            snippet = this.getSearchSnippet(doc.notes, qTrim);
        }

        return html`
            <div class="${baseClasses} ${stateClasses} ${layoutClasses} ${highlightClass}"
                 @touchstart=${() => {
                     this.longPressTimer = setTimeout(() => {
                         if (!this.selectionMode) {
                             this.toggleSelectionMode();
                             this.toggleSelection(doc.id);
                             void haptics.impact(ImpactStyle.Medium);
                         }
                     }, 600);
                 }}
                 @touchend=${() => clearTimeout(this.longPressTimer)}
                 @touchmove=${() => clearTimeout(this.longPressTimer)}
                 @click=${() => {
                     clearTimeout(this.longPressTimer);
                     if (this.selectionMode) this.toggleSelection(doc.id);
                     else location.hash = `#/doc/${doc.id}`;
                 }}>

                ${this.selectionMode ? html`
                    <div class="absolute top-2 left-2 z-10 w-6 h-6 rounded-full border-2 ${selected ? 'bg-emerald-500 border-emerald-500' : 'bg-black/50 border-slate-400'} flex items-center justify-center transition-colors">
                        ${selected ? html`
                            <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3"
                                      d="M5 13l4 4L19 7"></path>
                            </svg>` : null}
                    </div>
                ` : null}

                <div class="w-24 h-32 shrink-0 bg-slate-950 relative border-r border-slate-800/50">
                    ${thumb
                            ? html`<img src=${thumb}
                                        class="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity">`
                            : html`
                                <div class="w-full h-full bg-slate-800 animate-pulse flex items-center justify-center">
                                    <svg class="w-8 h-8 text-slate-700" fill="none" stroke="currentColor"
                                         viewBox="0 0 24 24">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                              d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
                                    </svg>
                                </div>`
                    }
                </div>

                <div class="p-4 flex-1 min-w-0 flex flex-col justify-center gap-1">
                    <h3 class="text-slate-200 font-medium truncate leading-tight text-sm" dir="auto">${doc.title}</h3>

                    <div class="flex items-center gap-2 text-xs text-slate-400">
                        <span>${doc.pageIds.length === 1 ? t('library.page_count_one') : t('library.page_count_other', {count: doc.pageIds.length})}</span>
                        <span>·</span><span>${date}</span>
                    </div>

                    ${doc.folder ? html`
                        <button @click=${(e: Event) => {
                            e.stopPropagation();
                            this.query = doc.folder!;
                            this.applyFilters();
                        }}
                                class="mt-1 text-[10px] text-emerald-500 font-bold bg-emerald-500/10 px-1.5 py-0.5 rounded w-fit hover:bg-emerald-500/20">
                            ${doc.folder}
                        </button>
                    ` : null}

                    ${snippet ? html`
                        <div class="mt-2 text-xs text-slate-400 bg-slate-950/50 p-2 rounded border border-slate-800/50 line-clamp-2 leading-relaxed">
                            ${snippet}
                        </div>
                    ` : null}

                </div>
            </div>
        `;
    }
}
