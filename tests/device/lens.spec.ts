// lens.spec.ts: the main flows on a real phone. Run with `npm run test:android`.
// Only what a real phone can show: Playwright on the computer covers the rest (npm run check).
import path from 'node:path';
import {ACTIVITY, adb, APP_ID, appMemoryMb, attach, closeShareSheet, expect, findScreenTextByScrolling, importPhoto, pressPhoneBack, screenTexts, sleep, swipeOnPage, test, topActivity, waitForOcr} from './phone';

const PHOTOS = path.resolve('tests/fixtures/photos');

test('P.1 Quick Scan opens the Google document scanner, and Back returns to Lens', async ({app: {page}}) => {
    await page.evaluate(() => { location.hash = '#/scan?new=1'; });
    await page.getByRole('button', {name: 'Start Scanner'}).click();
    await expect.poll(topActivity, {timeout: 15_000}).toContain('mlkit.docscan');
    pressPhoneBack();
    await expect.poll(topActivity).toContain(APP_ID);
    await expect(page.getByRole('button', {name: 'Start Scanner'})).toBeVisible();
});

test('P.2 A French page: save, then OCR reads it on the phone', async ({app: {page}}) => {
    await importPhoto(page, path.join(PHOTOS, 'french-invoice.jpg'));
    await page.getByRole('button', {name: 'Save Scan'}).click();
    await expect(page.locator('page-editor')).toBeHidden({timeout: 30_000});
    const ocr = await waitForOcr(page);
    expect(ocr?.status).toBe('done');
    expect(ocr?.text).toContain('Facture');
    expect(ocr?.text).toContain('Paris');
    // Every word keeps its own position (PDF text layer, "Show OCR" boxes): not one block.
    expect(ocr!.words).toBeGreaterThan(40);
    expect(ocr!.distinctBoxes).toBe(ocr!.words);
    expect(appMemoryMb()).toBeLessThan(400);
});

test('P.3 An Arabic page: OCR reads Arabic on the phone', async ({app: {page}}) => {
    await importPhoto(page, path.join(PHOTOS, 'arabic-clean.jpg'));
    await page.getByRole('button', {name: 'Save Scan'}).click();
    await expect(page.locator('page-editor')).toBeHidden({timeout: 30_000});
    const ocr = await waitForOcr(page);
    expect(ocr?.status).toBe('done');
    expect(ocr?.text).toContain('بسم الله الرحمن الرحيم');
    expect(ocr!.words).toBeGreaterThan(40);
    expect(ocr!.distinctBoxes).toBe(ocr!.words);
});

test('P.4 Export PDF opens the Android share sheet with the PDF', async ({app: {page}}) => {
    await importPhoto(page, path.join(PHOTOS, 'french-invoice.jpg'));
    await page.getByRole('button', {name: 'Save Scan'}).click();
    await page.getByTestId('btn-done').click();
    await page.getByTestId('btn-share-pdf').click();
    await expect.poll(topActivity, {timeout: 20_000}).toContain('intentresolver');
    const texts = screenTexts();
    expect(texts.some((t) => t.endsWith('.pdf'))).toBe(true);
    // The family path: if Signer Dev is installed, it is offered for the PDF. The sheet
    // lists more apps than fit on the screen, so scroll it (Dec 2026: with many apps
    // installed, Signer Dev sat below the visible part and the test failed).
    if (adb('shell', 'pm', 'list', 'packages', 'org.openwaqf.signer.dev').includes('signer.dev')) {
        expect(await findScreenTextByScrolling('Signer Dev'), 'Signer Dev is offered in the share sheet').toBe(true);
    }
    await closeShareSheet();
});

test('P.5 A very large photo (48 MP) opens and saves without the app dying', async ({app: {page}}) => {
    await importPhoto(page, path.join(PHOTOS, 'huge-6000x8000.jpg'));
    await page.getByRole('button', {name: 'Save Scan'}).click();
    await expect(page.locator('page-editor')).toBeHidden({timeout: 90_000});
    expect(adb('shell', 'pidof', APP_ID).trim()).not.toBe('');
});

test('P.6 Backup made on the phone restores on the phone with the same password', async ({app: {page}}) => {
    await importPhoto(page, path.join(PHOTOS, 'french-invoice.jpg'));
    await page.getByRole('button', {name: 'Save Scan'}).click();
    await expect(page.locator('page-editor')).toBeHidden({timeout: 30_000});
    await page.evaluate(() => { location.hash = '#/settings'; });
    await page.getByRole('button', {name: /Export Backup/}).click();
    await page.getByPlaceholder('Password').fill('test-1234');
    await page.getByRole('button', {name: 'Export', exact: true}).click();
    await expect.poll(topActivity, {timeout: 30_000}).toContain('intentresolver');
    // Read the exported file from the app's private storage before the share sheet closes.
    // The backup is streamed into the share folder (cache/share/<time>/), then shared.
    const file = adb('shell', 'run-as', APP_ID, 'find', 'cache/share', '-name', '*.slbk').trim().split(/\s+/)[0];
    expect(file).toMatch(/\.slbk$/);
    const base64 = adb('shell', 'run-as', APP_ID, 'base64', '-w', '0', file).trim();
    await closeShareSheet();
    // Closing the share sheet deletes the temporary copies (checked on the phone, Nov 2026).
    await expect.poll(() => adb('shell', 'run-as', APP_ID, 'find', 'cache/share', 'files', '-name', '*.slbk', '-o', '-name', '*.pdf').trim().split(/\s+/).filter(Boolean)).toEqual([]);

    // Restore it (through the app's restore code; the system picker cannot be scripted).
    await page.evaluate(async (b64) => {
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        (window as any).__restoreFile = new File([bytes], 'backup.slbk', {type: 'application/octet-stream'});
    }, base64);
    const restore = page.evaluate(() => (document.querySelector('settings-page') as any).importBackup((window as any).__restoreFile));
    await page.getByPlaceholder(/password/i).last().fill('test-1234');
    await page.getByRole('button', {name: 'Restore', exact: true}).click();
    await page.getByRole('button', {name: 'Replace my library'}).click({timeout: 30_000});
    await restore;
    await expect(page.getByText('Restore complete', {exact: false})).toBeVisible();
    const pages = await page.evaluate(() => new Promise<number>((resolve) => {
        const req = indexedDB.open('sahifah-lens');
        req.onsuccess = () => { const c = req.result.transaction(['pages']).objectStore('pages').count(); c.onsuccess = () => resolve(c.result); };
    }));
    expect(pages).toBe(1);
});

test('P.7 A finger drags a crop corner, and the corner follows', async ({app: {page}}) => {
    await importPhoto(page, path.join(PHOTOS, 'french-invoice.jpg'));
    await page.getByRole('button', {name: 'Crop'}).click();
    const handle = page.getByTestId('corner-handle-0');
    await expect(handle).toBeVisible();
    const quadBefore = await page.evaluate(() => (document.querySelector('page-editor') as any).quad[0]);
    const box = (await handle.boundingBox())!;
    await swipeOnPage(page, {x: box.x + box.width / 2, y: box.y + box.height / 2}, 120, 120);
    const quadAfter = await page.evaluate(() => (document.querySelector('page-editor') as any).quad[0]);
    expect(quadAfter.x - quadBefore.x, 'the corner moved right').toBeGreaterThan(50);
    expect(quadAfter.y - quadBefore.y, 'the corner moved down').toBeGreaterThan(50);
});

test('P.8 The phone\'s Back button closes the page viewer, goes to the library, then leaves Lens', async ({app: {page}}) => {
    await importPhoto(page, path.join(PHOTOS, 'french-invoice.jpg'));
    await page.getByRole('button', {name: 'Save Scan'}).click();
    await expect(page.locator('page-editor')).toBeHidden({timeout: 30_000});
    await page.getByTestId('btn-done').click();
    await page.getByRole('button', {name: 'Open page 1'}).first().click();
    const viewer = page.getByRole('button', {name: 'Close viewer'});
    await expect(viewer).toBeVisible();
    pressPhoneBack();
    await expect(viewer).toHaveCount(0);
    expect(await page.evaluate(() => location.hash)).toContain('#/doc/');
    pressPhoneBack();
    await expect(page.getByRole('heading', {name: 'Library'})).toBeVisible();
    expect(topActivity()).toContain(APP_ID);
    // Before Dec 2026: library, scan screen, library, scan screen, without end.
    pressPhoneBack();
    await expect.poll(topActivity, {timeout: 10_000}).not.toContain(APP_ID);
});

test('P.9 Deleting the only document leaves no folder behind and no "metadata loss" banner', async ({app: {page}}) => {
    await importPhoto(page, path.join(PHOTOS, 'french-invoice.jpg'));
    await page.getByRole('button', {name: 'Save Scan'}).click();
    await expect(page.locator('page-editor')).toBeHidden({timeout: 30_000});
    await page.getByTestId('btn-done').click();
    await page.getByTestId('btn-more').click();
    await page.getByRole('button', {name: 'Delete document'}).click();
    await expect.poll(() => adb('shell', 'run-as', APP_ID, 'find', 'files/docs', '-mindepth', '1').trim(), {timeout: 15_000}).toBe('');
    await page.reload();
    await expect(page.getByRole('heading', {name: 'Library'})).toBeVisible({timeout: 20_000});
    await page.waitForTimeout(4000); // the check runs a moment after start
    expect(await page.evaluate(() => localStorage.getItem('sahifah.storageRisk.indexMissing'))).toBeNull();
});

test('P.10 The list of documents is lost: the pages stay, and Recover brings them back', async ({app: {page}}) => {
    for (const photo of ['french-invoice.jpg', 'arabic-clean.jpg']) {
        await importPhoto(page, path.join(PHOTOS, photo));
        await page.getByRole('button', {name: 'Save Scan'}).click();
        await expect(page.locator('page-editor')).toBeHidden({timeout: 30_000});
    }
    await waitForOcr(page);
    const files = () => adb('shell', 'run-as', APP_ID, 'find', 'files/docs', '-type', 'f').trim().split(/\s+/).filter(Boolean).sort();
    const before = files();
    expect(before.length).toBeGreaterThanOrEqual(4); // two pages and their small pictures

    // Delete the list as a storage fault would: the page files are not touched.
    adb('shell', 'am', 'force-stop', APP_ID);
    adb('shell', 'run-as', APP_ID, 'rm', '-r', 'app_webview/Default/IndexedDB');
    for (let start = 0; start < 2; start++) { // the second start must not delete them either
        adb('shell', 'am', 'force-stop', APP_ID);
        adb('shell', 'am', 'start', '-W', '-n', ACTIVITY);
        const again = await attach();
        await expect(again.page.getByText('Your list of documents is missing', {exact: true})).toBeVisible({timeout: 20_000});
        await sleep(4000); // the clean-up runs a moment after start
        expect(files()).toEqual(before);
        if (start === 1) {
            await again.page.getByRole('link', {name: 'Recover', exact: true}).click();
            await again.page.getByRole('button', {name: 'Recover documents'}).click();
            await again.page.getByRole('dialog').getByRole('button', {name: 'Recover', exact: true}).click();
            await expect(again.page.getByText('Recovery complete', {exact: false})).toBeVisible({timeout: 30_000});
            const pages = await again.page.evaluate(() => new Promise<number>((resolve) => {
                const req = indexedDB.open('sahifah-lens');
                req.onsuccess = () => { const c = req.result.transaction(['pages']).objectStore('pages').count(); c.onsuccess = () => resolve(c.result); };
            }));
            expect(pages).toBe(2);
            expect(files()).toEqual(before);
        }
        await again.browser.close();
    }
});

test('P.11 A shared photo does not come in again when Android closed Lens in the background', async ({app: {page}}) => {
    await expect(page.getByRole('heading', {name: 'Library'})).toBeVisible();
    const photo = '/sdcard/Pictures/lens-dev-test.jpg';
    adb('push', path.join(PHOTOS, 'french-invoice.jpg'), photo);
    try {
        adb('shell', 'content', 'call', '--uri', 'content://media', '--method', 'scan_file', '--arg', photo);
        const row = adb('shell', `content query --uri content://media/external/images/media --projection _id --where "_display_name='lens-dev-test.jpg'"`);
        const uri = `content://media/external/images/media/${row.match(/_id=(\d+)/)![1]}`;
        adb('shell', 'am', 'force-stop', APP_ID);
        adb('shell', 'am', 'start', '-W', '--activity-clear-task', '-a', 'android.intent.action.SEND', '-t', 'image/jpeg',
            '-d', uri, '--eu', 'android.intent.extra.STREAM', uri, '--grant-read-uri-permission', '-n', ACTIVITY);
        const first = await attach();
        await expect(first.page.locator('page-editor')).toBeVisible({timeout: 30_000}); // the share works
        await first.browser.close();

        adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
        await sleep(2000);
        const pid = adb('shell', 'pidof', APP_ID).trim();
        adb('shell', 'am', 'kill', APP_ID); // as Android does when it needs the memory
        await expect.poll(() => adb('shell', `pidof ${APP_ID} || true`).trim(), {timeout: 15_000}).not.toBe(pid);

        adb('shell', 'am', 'start', '-W', '-a', 'android.intent.action.MAIN', '-c', 'android.intent.category.LAUNCHER', '-n', ACTIVITY);
        const again = await attach();
        await expect(again.page.getByRole('navigation')).toBeVisible({timeout: 20_000});
        await sleep(4000); // time enough for a share to open the editor
        await expect(again.page.locator('page-editor')).toHaveCount(0);
        await again.browser.close();
    } finally {
        adb('shell', `content delete --uri content://media/external/images/media --where "_display_name='lens-dev-test.jpg'"`);
        adb('shell', 'rm', '-f', photo);
    }
});

test('P.12 Android gives Lens no right to use the network', async ({app: {page}}) => {
    await expect(page.getByRole('heading', {name: 'Library'})).toBeVisible();
    expect(adb('shell', 'dumpsys', 'package', APP_ID)).not.toContain('android.permission.INTERNET');
});
