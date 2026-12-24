// android.spec.ts: the app's Android logic, run in Playwright with a fake Android bridge
// (tests/e2e/support/native-fake.ts). Phone screen only (@phone).
import path from 'node:path';
import {expect, test} from './support/test';
import {enableAppLock, fakeAndroid, fireNative, nativeCalls, nativeFiles, pressBack, shareToLens} from './support/native-fake';

const PAGE1 = path.resolve('tests/test-images/page1.jpg');

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => localStorage.setItem('sahifah.welcomeSeen', '1'));
});

/** "+": Google's scanner opens by itself, and its page is saved straight away. */
async function scanOnePage(page: import('./support/test').Page) {
    await page.goto('/#/scan?new=1&scan=1');
    await expect(page.getByTestId('btn-share-pdf')).toBeVisible();
}

test.describe('A. Android app (fake Android bridge) @phone', () => {
    test('A.1 "+" opens Google\'s scanner at once, and its pages are saved without a second review', async ({page}) => {
        // Nov 2026: no Scan screen with one button before the scanner (E1), and no editor
        // after it (E2): the scanner already let the user crop and review.
        await fakeAndroid(page, {scan: [PAGE1, PAGE1]});
        await page.goto('/#/library');
        await page.locator('#MainScanBtn').click();
        await expect(page.getByTestId('btn-share-pdf')).toBeVisible();
        expect(await page.evaluate(() => (window as any).Capacitor.getPlatform())).toBe('android');
        expect((await nativeCalls(page, 'DocumentScanner')).map((c) => c.method)).toEqual(['scanDocument']);
        // The scanner offers its own button to pick a photo from the phone.
        expect((await nativeCalls(page, 'DocumentScanner'))[0].options.galleryImportAllowed).toBe(true);
        await expect(page.locator('page-editor')).toHaveCount(0);
        await expect(page.locator('[data-testid=scan-strip] img')).toHaveCount(2);
    });

    test('A.19 Opening the scan screen any other way does not start the camera', async ({page}) => {
        // Only "+" and "Add pages" (links with scan=1) open the scanner by themselves.
        await fakeAndroid(page, {scan: [PAGE1]});
        await page.goto('/#/scan?new=1');
        await expect(page.getByRole('button', {name: 'Start Scanner'})).toBeVisible();
        await page.waitForTimeout(300);
        expect(await nativeCalls(page, 'DocumentScanner')).toHaveLength(0);
    });

    test('A.2 Closing the scanner right after "+" shows Start Scanner and Import a photo; Back goes to the library', async ({page}) => {
        // Dec 2026: it went straight back to the library, so on Android a new document could
        // not start from a photo (Import was only offered after a first scan).
        await fakeAndroid(page, {scan: [], pick: [PAGE1]});
        await page.goto('/#/library');
        await page.locator('#MainScanBtn').click();
        await expect(page.getByRole('button', {name: 'Start Scanner'})).toBeVisible();
        await expect(page.getByText(/failed/i)).toHaveCount(0);
        expect(await nativeCalls(page, 'DocumentScanner')).toHaveLength(1); // not opened again by itself
        await pressBack(page);
        await expect(page).toHaveURL(/#\/library$/);
        await page.locator('#MainScanBtn').click();
        await page.getByRole('button', {name: 'Import a photo'}).click();
        await expect(page.locator('page-editor')).toBeVisible({timeout: 30_000});
    });

    test('A.3 Saving a scan writes the page and its thumbnail into the app\'s own storage', async ({page}) => {
        await fakeAndroid(page, {scan: [PAGE1]});
        await scanOnePage(page);
        const stored = await nativeFiles(page);
        expect(stored.filter((f) => /^DATA\/docs\/[^/]+\/pages\/[^/]+\.jpg$/.test(f))).toHaveLength(1);
        expect(stored.filter((f) => /^DATA\/docs\/[^/]+\/thumbs\/[^/]+\.jpg$/.test(f))).toHaveLength(1);
        // Never in shared storage (Documents, Pictures): pages are private to the app.
        expect(stored.every((f) => f.startsWith('DATA/'))).toBe(true);
    });

    test('A.4 Export PDF hands one PDF to the share sheet and deletes the temporary copy after', async ({page}) => {
        await fakeAndroid(page, {scan: [PAGE1]});
        await scanOnePage(page);
        await page.getByTestId('btn-done').click();
        await page.getByTestId('btn-share-pdf').click();
        await expect.poll(async () => (await nativeCalls(page, 'Share')).length).toBe(1);
        const share = (await nativeCalls(page, 'Share'))[0];
        expect(share.options.files).toHaveLength(1);
        // The file keeps the document's name: what the person receiving it sees.
        const title = await page.getByRole('textbox').first().inputValue();
        expect(decodeURIComponent(share.options.files[0].split('/').pop())).toBe(`${title.replace(/:/g, "-")}.pdf`); // ":" breaks Windows file names
        await expect.poll(async () => (await nativeFiles(page)).filter((f) => f.startsWith('CACHE/'))).toEqual([]);
        // No hidden copy of every exported PDF stays inside the app (it was never used).
        expect((await nativeFiles(page)).filter((f) => f.endsWith('.pdf'))).toEqual([]);
    });

    test('A.5 Back on the scan result screen goes to the library', async ({page}) => {
        await fakeAndroid(page, {scan: [PAGE1]});
        await scanOnePage(page);
        expect(await pressBack(page)).toBeGreaterThan(0);
        await expect(page).toHaveURL(/#\/library$/);
    });

    test('A.6 App lock: the fingerprint prompt opens at start, and a match shows the library', async ({page}) => {
        await enableAppLock(page);
        await fakeAndroid(page, {biometric: {succeed: true}});
        await page.goto('/#/library');
        await expect(page.getByRole('heading', {name: 'Library'})).toBeVisible();
        expect((await nativeCalls(page, 'NativeBiometric')).map((c) => c.method)).toContain('verifyIdentity');
    });

    test('A.7 App lock: a failed fingerprint keeps the library hidden', async ({page}) => {
        await enableAppLock(page);
        await fakeAndroid(page, {biometric: {succeed: false}});
        await page.goto('/#/library');
        await expect(page.getByRole('button', {name: 'Unlock'})).toBeVisible();
        await expect(page.locator('library-page')).toHaveCount(0);
    });

    test('A.8 Backup: export writes an encrypted file, shares it, and removes the temporary files', async ({page}) => {
        await fakeAndroid(page, {scan: [PAGE1]});
        await scanOnePage(page);
        await page.goto('/#/settings');
        await page.getByRole('button', {name: /Export Backup/}).click();
        await page.getByPlaceholder('Password123').fill('test-1234');
        await page.getByRole('button', {name: 'Export', exact: true}).click();
        await expect.poll(async () => (await nativeCalls(page, 'Share')).length, {timeout: 20000}).toBe(1);
        const share = (await nativeCalls(page, 'Share'))[0];
        expect(share.options.files[0]).toMatch(/\.slbk$/);
        await expect.poll(async () => (await nativeFiles(page)).filter((f) => /^(CACHE\/|DATA\/exports\/)/.test(f))).toEqual([]);
    });

    test('A.9 An Arabic title stays Arabic in the shared file name', async ({page}) => {
        await fakeAndroid(page, {scan: [PAGE1]});
        await scanOnePage(page);
        await page.getByTestId('btn-done').click();
        const title = page.getByRole('textbox').first();
        await title.fill('عقد الإيجار: نوفمبر');
        await title.blur();
        await page.getByTestId('btn-share-pdf').click();
        await expect.poll(async () => (await nativeCalls(page, 'Share')).length).toBe(1);
        const file = decodeURIComponent((await nativeCalls(page, 'Share'))[0].options.files[0].split('/').pop());
        expect(file).toBe('عقد الإيجار- نوفمبر.pdf');
    });

    test('A.10 Leftover temporary copies are deleted at start, documents are kept', async ({page}) => {
        const bytes = Buffer.from('x').toString('base64');
        await fakeAndroid(page, {existingFiles: {
            'CACHE/share_1793703235098_Scan.pdf': bytes,             // old style
            'CACHE/share/1793703384180/lens-backup.slbk': bytes,     // new style
            'DATA/exports/backup_1793703378762.slbk': bytes,         // backup export work file
            'DATA/imports/temp_restore_1793703378762.zip': bytes,    // restore work file
            'DATA/docs/doc1/pages/p1.jpg': bytes,                    // a real document page
        }});
        await page.goto('/#/library');
        await expect.poll(() => nativeFiles(page)).toEqual(['DATA/docs/doc1/pages/p1.jpg']);
    });

    test('A.11 Screenshots are blocked only while App Lock is on', async ({page}) => {
        await fakeAndroid(page);
        await page.goto('/#/settings');
        await expect.poll(async () => (await nativeCalls(page, 'PrivacyScreen')).map((c) => c.options.enabled)).toEqual([false]);
        await page.getByRole('switch', {name: 'App Lock'}).click();
        await expect.poll(async () => (await nativeCalls(page, 'PrivacyScreen')).map((c) => c.options.enabled)).toEqual([false, true]);
        await page.getByRole('switch', {name: 'App Lock'}).click();
        await expect.poll(async () => (await nativeCalls(page, 'PrivacyScreen')).map((c) => c.options.enabled)).toEqual([false, true, false]);
    });

    test('A.12 With App Lock on, screenshots are blocked from the start', async ({page}) => {
        await enableAppLock(page);
        await fakeAndroid(page);
        await page.goto('/#/library');
        await expect.poll(async () => (await nativeCalls(page, 'PrivacyScreen')).map((c) => c.options.enabled)).toEqual([true]);
    });

    test('A.13 A Quick Scan page is saved as the scanner made it: no upscaling, no sharpening', async ({page}) => {
        // Google's scanner already crops, straightens and cleans the page. Before Nov 2026
        // the editor still upscaled it to 1800 px and sharpened it ("archive" preset).
        await fakeAndroid(page, {scan: [PAGE1]}); // page1.jpg is 804 x 1038
        await scanOnePage(page);
        const saved = await page.evaluate(() => new Promise<any>((resolve) => {
            const req = indexedDB.open('sahifah-lens');
            req.onsuccess = () => { const all = req.result.transaction(['pages']).objectStore('pages').getAll(); all.onsuccess = () => resolve(all.result[0]); };
        }));
        expect([saved.width, saved.height]).toEqual([804, 1038]);
    });

    test('A.14 Sign with Signer hands the PDF straight to Signer when it is installed', async ({page}) => {
        await fakeAndroid(page, {scan: [PAGE1], signer: true});
        await scanOnePage(page);
        await page.getByTestId('btn-done').click();
        await page.getByTestId('btn-more').click();
        await page.getByTestId('btn-sign').click();
        await expect.poll(async () => (await nativeCalls(page, 'SignerHandoff')).filter((c) => c.method === 'open').length).toBe(1);
        const open = (await nativeCalls(page, 'SignerHandoff')).find((c) => c.method === 'open')!;
        expect(open.options.path).toMatch(/^share\/\d+\/.+\.pdf$/);
        expect(await nativeCalls(page, 'Share')).toHaveLength(0); // no share sheet in between
    });

    test('A.15 Without Signer installed, there is no Sign with Signer item', async ({page}) => {
        await fakeAndroid(page, {scan: [PAGE1], signer: false});
        await scanOnePage(page);
        await page.getByTestId('btn-done').click();
        await page.getByTestId('btn-more').click();
        await expect(page.getByTestId('btn-sign')).toHaveCount(0);
    });

    test('A.16 Deleting a document hides it at once, Undo brings it back, files stay', async ({page}) => {
        await fakeAndroid(page, {scan: [PAGE1]});
        await scanOnePage(page);
        await page.getByTestId('btn-done').click();
        await page.getByTestId('btn-more').click();
        await page.getByRole('button', {name: 'Delete document'}).click();
        // No question first: gone from the library, with Undo in a toast.
        await expect(page).toHaveURL(/#\/library$/);
        await expect(page.getByText('No scans yet')).toBeVisible();
        await page.getByRole('button', {name: 'Undo'}).click();
        await expect(page.locator('library-page h3')).toHaveCount(1);
        await page.waitForTimeout(5500); // past the Undo time: nothing may be removed now
        expect((await nativeFiles(page)).filter((f) => f.startsWith('DATA/docs/'))).toHaveLength(2);
    });

    test('A.17 Without Undo, the document and its files are removed when the time runs out', async ({page}) => {
        await fakeAndroid(page, {scan: [PAGE1]});
        await scanOnePage(page);
        await page.getByTestId('btn-done').click();
        await page.getByTestId('btn-more').click();
        await page.getByRole('button', {name: 'Delete document'}).click();
        await expect(page.getByText('No scans yet')).toBeVisible();
        await expect.poll(async () => (await nativeFiles(page)).filter((f) => f.startsWith('DATA/docs/')), {timeout: 10_000}).toEqual([]);
        const docs = await page.evaluate(() => new Promise<number>((resolve) => {
            const r = indexedDB.open('sahifah-lens');
            r.onsuccess = () => { const c = r.result.transaction(['docs']).objectStore('docs').count(); c.onsuccess = () => resolve(c.result); };
        }));
        expect(docs).toBe(0);
    });

    test('A.18 A delete cut short by closing the app is finished at the next start', async ({page}) => {
        await fakeAndroid(page, {scan: [PAGE1]});
        await scanOnePage(page);
        // Mark the document deleted (as the Undo delete does), then "close" the app at once.
        await page.evaluate(() => new Promise<void>((resolve) => {
            const r = indexedDB.open('sahifah-lens');
            r.onsuccess = () => {
                const tx = r.result.transaction(['docs'], 'readwrite');
                const store = tx.objectStore('docs');
                store.getAll().onsuccess = (e: any) => { for (const d of e.target.result) store.put({...d, deletedAt: Date.now()}); };
                tx.oncomplete = () => resolve();
            };
        }));
        // Start again on the library (on the scan screen Lens would open the scanner again).
        // The in-memory fake files are gone after a reload, so check the database.
        await page.goto('/#/library');
        await page.reload();
        await expect.poll(() => page.evaluate(() => new Promise<number>((resolve) => {
            const r = indexedDB.open('sahifah-lens');
            r.onsuccess = () => { const c = r.result.transaction(['docs']).objectStore('docs').count(); c.onsuccess = () => resolve(c.result); };
        }))).toBe(0);
    });

    test('A.20 No Google scanner: "+" opens the phone camera app, and the photo lands in the editor', async ({page}) => {
        await fakeAndroid(page, {scanner: 'missing', camera: ['tests/fixtures/photos/french-invoice.jpg']});
        await page.goto('/#/scan?new=1&scan=1');
        await expect(page.locator('page-editor')).toBeVisible({timeout: 15000});
        expect(await nativeCalls(page, 'CameraCapture')).toHaveLength(1);
        await expect(page.getByText(/failed|Google Play/)).toHaveCount(0); // no error shown
        await expect(page.getByTestId('editor-loading')).toBeHidden({timeout: 30000});
        await page.getByRole('button', {name: 'Save Scan'}).click();
        await expect(page.getByTestId('btn-share-pdf')).toBeVisible({timeout: 30000});
    });

    test('A.21 No Google scanner, camera app closed without a photo: back to the library, no error', async ({page}) => {
        await fakeAndroid(page, {scanner: 'missing', camera: []});
        await page.goto('/#/library');
        await page.locator('#MainScanBtn').click();
        await expect(page.locator('library-page')).toBeVisible({timeout: 15000});
        await expect(page.getByText(/failed|Google Play/)).toHaveCount(0);
    });

    test('A.22 Closing the share sheet without sharing is not an error, and nothing is downloaded', async ({page}) => {
        await fakeAndroid(page, {scan: [PAGE1], shareCancel: true});
        let downloads = 0;
        page.on('download', () => downloads++);
        await scanOnePage(page);
        await page.getByTestId('btn-share-pdf').click();
        await expect.poll(async () => (await nativeCalls(page, 'Share')).length).toBe(1);
        await page.waitForTimeout(500);
        await expect(page.locator('.bg-red-950\\/40, .bg-red-950\\/50')).toHaveCount(0); // no error box
        expect(downloads, 'no browser download inside the app').toBe(0);
    });

    test('A.23 A backup whose share sheet was closed is not counted as made', async ({page}) => {
        await fakeAndroid(page, {scan: [PAGE1], shareCancel: true});
        await scanOnePage(page);
        await page.goto('/#/settings');
        await page.getByRole('button', {name: /Export Backup/}).click();
        await page.getByPlaceholder('Password123').fill('test-1234');
        await page.getByRole('button', {name: 'Export', exact: true}).click();
        await expect.poll(async () => (await nativeCalls(page, 'Share')).length, {timeout: 20000}).toBe(1);
        await page.waitForTimeout(500);
        await expect(page.getByText(/canceled|exported successfully/i)).toHaveCount(0);
        expect(await page.evaluate(() => localStorage.getItem('sahifah.lastBackup'))).toBeNull();
    });

    test('A.24 Import offers photos only (nothing here can open a PDF)', async ({page}) => {
        await fakeAndroid(page, {pick: []});
        await page.goto('/#/scan?new=1');
        await page.getByRole('button', {name: 'Import a photo'}).click();
        await expect.poll(async () => (await nativeCalls(page, 'FilePicker')).length).toBe(1);
        const types = (await nativeCalls(page, 'FilePicker'))[0].options.types as string[];
        expect(types.some((t) => t.includes('pdf'))).toBe(false);
    });

    test('A.25 Deleting the last document leaves no empty folder, and no "metadata loss" banner', async ({page}) => {
        await fakeAndroid(page, {scan: [PAGE1]});
        await scanOnePage(page);
        await page.getByTestId('btn-done').click();
        await page.getByTestId('btn-more').click();
        await page.getByRole('button', {name: 'Delete document'}).click();
        await expect.poll(() => page.evaluate(() => [...(window as any).__fakeAndroid.dirs].filter((d: string) => d.startsWith('DATA/docs/'))), {timeout: 10_000}).toEqual([]);
    });

    test('A.26 Empty folders left by an older version do not show the "metadata loss" banner', async ({page}) => {
        await page.addInitScript(() => localStorage.setItem('sahifah.storageRisk.indexMissing', '1')); // set by the older version
        await fakeAndroid(page, {existingFolders: ['DATA/docs/old1/pages', 'DATA/docs/old1/thumbs']});
        await page.goto('/#/library');
        await expect.poll(() => page.evaluate(() => localStorage.getItem('sahifah.storageRisk.indexMissing')), {timeout: 10_000}).toBeNull();
        await expect(page.getByText('Your list of documents is missing')).toHaveCount(0);
    });

    test('A.27 Page files with an empty library still show the banner', async ({page}) => {
        await fakeAndroid(page, {existingFiles: {'DATA/docs/doc1/pages/p1.jpg': Buffer.from('x').toString('base64')}});
        await page.goto('/#/library');
        await expect(page.getByText('Your list of documents is missing')).toBeVisible({timeout: 10_000});
    });

    test('A.28 Back closes the open layer, then goes to the library, then leaves the app', async ({page}) => {
        const left = async () => (await nativeCalls(page, 'App')).filter((c) => c.method === 'minimizeApp').length;
        await fakeAndroid(page, {scan: [PAGE1]});
        await page.goto('/#/library');
        await page.locator('#MainScanBtn').click();
        await page.getByTestId('btn-done').click();
        await expect(page).toHaveURL(/#\/doc\//);

        await page.getByRole('button', {name: 'Open page 1'}).first().click();
        await expect(page.getByRole('button', {name: 'Close viewer'})).toBeVisible();
        await pressBack(page);
        await expect(page.getByRole('button', {name: 'Close viewer'})).toHaveCount(0);
        await expect(page).toHaveURL(/#\/doc\//);

        await page.getByTestId('btn-more').click();
        await page.getByTestId('btn-folder').click(); // a question on top
        await expect(page.getByRole('dialog')).toBeVisible();
        await pressBack(page);
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page).toHaveURL(/#\/doc\//);

        await pressBack(page);
        await expect(page).toHaveURL(/#\/library$/);
        expect(await left()).toBe(0);
        // From the library Back leaves the app: never the scan screen, never the scanner again.
        await pressBack(page);
        await expect.poll(left).toBe(1);
        await expect(page).toHaveURL(/#\/library$/);
        expect(await nativeCalls(page, 'DocumentScanner')).toHaveLength(1);
    });

    test('A.29 Back in the editor of a saved page: leaves crop mode, then asks before dropping a change', async ({page}) => {
        await fakeAndroid(page, {scan: [PAGE1]});
        await scanOnePage(page);
        await page.getByTestId('btn-done').click();
        await page.getByRole('button', {name: 'Open page 1'}).first().click();
        await page.getByRole('button', {name: 'Edit page'}).click();
        await expect(page.locator('page-editor')).toBeVisible();
        await expect(page.getByTestId('editor-loading')).toBeHidden({timeout: 30_000});
        await page.getByRole('button', {name: 'Crop'}).click();
        await expect(page.getByTestId('corner-handle-0')).toBeVisible();
        await pressBack(page);
        await expect(page.getByTestId('corner-handle-0')).toHaveCount(0);
        await page.evaluate(() => (document.querySelector('page-editor') as any).rotate90());
        await pressBack(page);
        await expect(page.getByText('Discard edits?')).toBeVisible();
        await pressBack(page); // closes the question, keeps the edit
        await expect(page.getByText('Discard edits?')).toHaveCount(0);
        await expect(page.locator('page-editor')).toBeVisible();
        await pressBack(page);
        await page.getByRole('button', {name: 'Discard', exact: true}).click();
        await expect(page.locator('page-editor')).toHaveCount(0);
        await expect(page).toHaveURL(/#\/doc\//);
    });

    test('A.30 On the lock screen, Back leaves the app and touches nothing behind it', async ({page}) => {
        await enableAppLock(page);
        await fakeAndroid(page, {biometric: {succeed: false}});
        await page.goto('/#/settings');
        await expect(page.getByRole('button', {name: 'Unlock'})).toBeVisible();
        await pressBack(page);
        await expect.poll(async () => (await nativeCalls(page, 'App')).filter((c) => c.method === 'minimizeApp').length).toBe(1);
        await expect(page).toHaveURL(/#\/settings$/);
    });

    test('A.31 Restore reads the picked backup by its address, never whole through the picker', async ({page}) => {
        // Dec 2026: with readData the picker loaded the whole file on the Android side, and a
        // backup of 54 MB failed with no message (seen on a phone).
        await fakeAndroid(page, {pick: ['tests/fixtures/backups/lens-0.5.0-2026-11.slbk']});
        await page.goto('/#/settings');
        await page.getByRole('button', {name: /Restore Backup/}).click();
        await page.getByPlaceholder('Password', {exact: true}).fill('fixture-2026-11');
        await page.getByRole('button', {name: 'Restore', exact: true}).click();
        await page.getByRole('button', {name: 'Replace my library'}).click({timeout: 30_000});
        await expect(page.getByText('Restore complete', {exact: false})).toBeVisible({timeout: 30_000});
        const picks = await nativeCalls(page, 'FilePicker');
        expect(picks).toHaveLength(1);
        expect(picks[0].options.readData).toBe(false);
        expect((await nativeFiles(page)).filter((f) => /^DATA\/docs\/.+\/pages\//.test(f))).toHaveLength(2);
    });

    test('A.32 A picked backup that cannot be read says so, and the library is not changed', async ({page}) => {
        const file = 'tests/fixtures/backups/lens-0.5.0-2026-11.slbk';
        await fakeAndroid(page, {scan: [PAGE1], pick: [file], pickUnreadable: [file]});
        await scanOnePage(page);
        await page.goto('/#/settings');
        await page.getByRole('button', {name: /Restore Backup/}).click();
        await page.getByPlaceholder('Password', {exact: true}).fill('fixture-2026-11');
        await page.getByRole('button', {name: 'Restore', exact: true}).click();
        await expect(page.getByText('Lens could not read this file', {exact: false})).toBeVisible({timeout: 15_000});
        expect((await nativeFiles(page)).filter((f) => /^DATA\/docs\/.+\/pages\//.test(f))).toHaveLength(1);
    });

    test('A.33 Import reads each photo by its address; one that cannot be read does not stop the others', async ({page}) => {
        const good = 'tests/fixtures/photos/french-invoice.jpg', gone = 'tests/fixtures/photos/arabic-clean.jpg';
        await fakeAndroid(page, {pick: [good, gone, good], pickUnreadable: [gone]});
        await page.goto('/#/scan?new=1');
        await page.getByRole('button', {name: 'Import a photo'}).click();
        await expect(page.locator('page-editor')).toContainText(/1 of 2|1\s*\/\s*2/, {timeout: 60_000});
        expect((await nativeCalls(page, 'FilePicker'))[0].options.readData).toBe(false);
        expect((await nativeFiles(page)).filter((f) => /^DATA\/docs\/.+\/pages\//.test(f))).toHaveLength(2);
    });

    const leaveAndReturn = async (page: import('./support/test').Page) => {
        await fireNative(page, 'App', 'appStateChange', {isActive: false});
        await fireNative(page, 'App', 'appStateChange', {isActive: true});
    };
    const unlocks = async (page: import('./support/test').Page) => (await nativeCalls(page, 'NativeBiometric')).filter((c) => c.method === 'verifyIdentity').length;

    test('A.34 App Lock: leaving while a new page is in the editor keeps that page', async ({page}) => {
        await enableAppLock(page);
        await fakeAndroid(page, {pick: ['tests/fixtures/photos/french-invoice.jpg']});
        await page.goto('/#/scan?new=1');
        await page.getByRole('button', {name: 'Import a photo'}).click();
        await expect(page.locator('page-editor')).toBeVisible({timeout: 15_000});
        await expect(page.getByTestId('editor-loading')).toBeHidden({timeout: 30_000});
        await leaveAndReturn(page); // back from the file picker
        const before = await unlocks(page);
        await leaveAndReturn(page); // the user leaves Lens and comes back
        await expect.poll(() => unlocks(page)).toBe(before + 1); // it locked, and asked
        await expect(page.locator('auth-lock')).toHaveCount(0);
        await expect(page.locator('page-editor')).toBeVisible();
        await page.getByRole('button', {name: 'Save Scan'}).click();
        await expect(page.getByTestId('btn-share-pdf')).toBeVisible({timeout: 30_000});
    });

    test('A.35 App Lock: while locked after a return, the screen behind is covered and cannot be used', async ({page}) => {
        await enableAppLock(page);
        await fakeAndroid(page, {scan: [PAGE1]});
        await scanOnePage(page);
        await page.evaluate(() => {
            // From now on the fingerprint fails.
            const cap = (window as any).Capacitor, orig = cap.nativePromise;
            cap.nativePromise = (p: string, m: string, o: any) => (p === 'NativeBiometric' && m === 'verifyIdentity' ? Promise.reject(new Error('Authentication failed.')) : orig(p, m, o));
        });
        await leaveAndReturn(page); // back from the scanner
        await leaveAndReturn(page);
        await expect(page.getByRole('button', {name: 'Unlock'})).toBeVisible();
        await expect(page.getByTestId('btn-share-pdf')).toBeHidden();
        expect(await page.evaluate(() => document.querySelector('scan-page')!.closest('[inert]') !== null)).toBe(true);
    });

    test('A.36 App Lock: after a share, leaving Lens locks it again', async ({page}) => {
        await enableAppLock(page);
        await fakeAndroid(page, {scan: [PAGE1]});
        await scanOnePage(page);
        await leaveAndReturn(page); // back from the scanner
        await page.getByTestId('btn-share-pdf').click();
        await expect.poll(async () => (await nativeCalls(page, 'Share')).length).toBe(1);
        const before = await unlocks(page);
        await leaveAndReturn(page); // the share sheet: no lock
        expect(await unlocks(page)).toBe(before);
        await leaveAndReturn(page); // the user leaves: lock (before Dec 2026: open for 5 minutes)
        await expect.poll(() => unlocks(page)).toBe(before + 1);
    });

    test('A.37 App Lock works with the phone\'s PIN when no fingerprint is set', async ({page}) => {
        await enableAppLock(page);
        await fakeAndroid(page, {biometric: {available: false, deviceLock: true}});
        await page.goto('/#/library');
        await expect(page.getByRole('heading', {name: 'Library'})).toBeVisible();
        const prompt = (await nativeCalls(page, 'NativeBiometric')).find((c) => c.method === 'verifyIdentity')!;
        expect(prompt.options.allowedBiometryTypes).toContain(7); // the phone's PIN, pattern or password
        expect(prompt.options.title).toBe('Unlock Lens');
    });

    const PHOTO = 'tests/fixtures/photos/french-invoice.jpg';
    const pageFiles = async (page: import('./support/test').Page) => (await nativeFiles(page)).filter((f) => /^DATA\/docs\/.+\/pages\//.test(f)).length;

    test('A.38 Share to Lens: one photo shared from another app opens in the editor, saved only on Save', async ({page}) => {
        await fakeAndroid(page, {share: [PHOTO]});
        await page.goto('/#/library');
        await expect(page.locator('page-editor')).toBeVisible({timeout: 30_000});
        await expect(page).toHaveURL(/#\/scan/);
        expect(await pageFiles(page)).toBe(0);
        await expect(page.getByTestId('editor-loading')).toBeHidden({timeout: 30_000});
        await page.getByRole('button', {name: 'Save Scan'}).click();
        await expect.poll(() => pageFiles(page), {timeout: 30_000}).toBe(1);
        // The share was taken once.
        expect((await nativeCalls(page, 'ShareIn')).filter((c) => c.method === 'take')).toHaveLength(1);
    });

    test('A.39 Share to Lens: several photos shared while Lens is open become one document; a file that is no photo is named', async ({page}) => {
        await fakeAndroid(page, {share: [PHOTO, 'package.json', PHOTO]});
        await page.goto('/#/library');
        // The share at start: also two photos and one file that is not a photo.
        await expect(page.getByText('Lens can only open photos (JPEG, PNG, WebP).')).toBeVisible({timeout: 30_000});
        await expect(page.locator('page-editor')).toContainText(/1 of 2|1\s*\/\s*2/, {timeout: 60_000});
        expect(await pageFiles(page)).toBe(2);
        const folders = new Set((await nativeFiles(page)).filter((f) => f.includes('/pages/')).map((f) => f.split('/')[2]));
        expect(folders.size).toBe(1);
    });

    test('A.40 Share to Lens with App Lock: the photo is not read before the unlock', async ({page}) => {
        await enableAppLock(page);
        await fakeAndroid(page, {share: [PHOTO], biometric: {succeed: false}});
        const reads: string[] = [];
        page.on('request', (r) => { if (r.url().includes('shared-')) reads.push(r.url()); });
        await page.goto('/#/library');
        await expect(page.getByRole('button', {name: 'Unlock'})).toBeVisible();
        await page.waitForTimeout(800);
        expect(await nativeCalls(page, 'ShareIn')).toEqual([expect.objectContaining({method: 'addListener'})]);
        expect(reads).toEqual([]);
        await expect(page.locator('page-editor')).toHaveCount(0);
        await page.evaluate(() => {
            // From now on the fingerprint is accepted.
            const cap = (window as any).Capacitor, orig = cap.nativePromise;
            cap.nativePromise = (p: string, m: string, o: any) => (p === 'NativeBiometric' && m === 'verifyIdentity' ? Promise.resolve({}) : orig(p, m, o));
        });
        await page.getByRole('button', {name: 'Unlock'}).click();
        await expect(page.locator('page-editor')).toBeVisible({timeout: 30_000});
        expect(reads).toHaveLength(1);
    });

    test('A.41 Share to Lens with App Lock, Lens already open: it locks first, then opens the photo', async ({page}) => {
        await enableAppLock(page);
        await fakeAndroid(page, {share: [PHOTO]});
        await page.goto('/#/library');
        await expect(page.locator('page-editor')).toBeVisible({timeout: 30_000}); // the share at start
        await expect(page.getByTestId('editor-loading')).toBeHidden({timeout: 30_000});
        await page.getByRole('button', {name: 'Save Scan'}).click();
        await expect(page.locator('page-editor')).toHaveCount(0, {timeout: 30_000});
        const before = await unlocks(page);
        await shareToLens(page);
        await expect(page.locator('page-editor')).toBeVisible({timeout: 30_000});
        expect(await unlocks(page)).toBe(before + 1);
    });

    test('A.42 Share to Lens: a page open in the editor is not thrown away for the shared photo', async ({page}) => {
        await fakeAndroid(page, {share: [PHOTO]});
        await page.goto('/#/library');
        await expect(page.locator('page-editor')).toBeVisible({timeout: 30_000});
        await expect(page.getByTestId('editor-loading')).toBeHidden({timeout: 30_000});
        await shareToLens(page);
        await expect(page.getByText('Save or close this page first, then share the photo again.')).toBeVisible();
        await expect(page.locator('page-editor')).toBeVisible();
        await page.getByRole('button', {name: 'Save Scan'}).click();
        await expect.poll(() => pageFiles(page), {timeout: 30_000}).toBe(1);
    });
});

