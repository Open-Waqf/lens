// jan-2027-fixes.spec.ts: one test per fault found in the code review of January 2027.
// Each one failed before its fix. The lost list of documents has its own file (lost-list.spec.ts).
import fs from 'node:fs';
import {expect, test, type Page} from './support/test';
import {enableAppLock, fakeAndroid, fireNative, nativeCalls, nativeFiles, pressBack, shareToLens, type FakeAndroidOptions} from './support/native-fake';

const PHOTO = 'tests/fixtures/photos/french-invoice.jpg';
const BACKUP = 'tests/fixtures/backups/lens-0.5.0-2026-11.slbk';
const b64 = fs.readFileSync(PHOTO).toString('base64');

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => localStorage.setItem('sahifah.welcomeSeen', '1'));
});

async function put(page: Page, docs: any[], pages: any[]) {
    await page.evaluate(async ([docs, pages]) => {
        const idb = await new Promise<IDBDatabase>((res) => { const q = indexedDB.open('sahifah-lens'); q.onsuccess = () => res(q.result); });
        await new Promise<void>((res) => {
            const tx = idb.transaction(['docs', 'pages'], 'readwrite');
            for (const d of docs) tx.objectStore('docs').put(d);
            for (const p of pages) tx.objectStore('pages').put(p);
            tx.oncomplete = () => res();
        });
        idb.close();
    }, [docs, pages] as const);
}

/** One document with `count` pages in the phone's storage. */
async function openWithDoc(page: Page, count: number, options: FakeAndroidOptions = {}) {
    const files: Record<string, string> = {}, pages: any[] = [], ids: string[] = [];
    for (let i = 0; i < count; i++) {
        const id = `p${i}`, imagePath = `docs/d1/pages/${id}.jpg`, thumbPath = `docs/d1/thumbs/${id}.jpg`;
        files[`DATA/${imagePath}`] = files[`DATA/${thumbPath}`] = b64;
        pages.push({id, docId: 'd1', imagePath, thumbPath, width: 1, height: 1, rotation: 0, createdAt: i, ocrStatus: 'done', words: [{text: 'hello', box: [0, 0, 1, 1], confidence: 90}]});
        ids.push(id);
    }
    await fakeAndroid(page, {existingFiles: files, ...options});
    await page.goto('/#/library');
    await expect(page.locator('library-page, page-editor').first()).toBeVisible({timeout: 30_000}); // the editor: a share at start
    await put(page, [{id: 'd1', title: 'Contract', folder: null, tags: [], pageIds: ids, createdAt: 1, updatedAt: 1}], pages);
    // Start again with a healthy library: the first start saw the files without their list.
    await page.reload();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('sahifah.storageRisk.indexMissing')), {timeout: 10_000}).toBeNull();
}

test('J.1 With App Lock on, the error screen is not shown before the unlock', async ({page}) => {
    await enableAppLock(page);
    await fakeAndroid(page);
    await page.goto('/#/library');
    await expect(page.locator('library-page')).toBeVisible();
    await page.evaluate(() => {
        const cap = (window as any).Capacitor, orig = cap.nativePromise; // from now on the fingerprint fails
        cap.nativePromise = (p: string, m: string, o: any) => (m === 'verifyIdentity' ? Promise.reject(new Error('Authentication failed.')) : orig(p, m, o));
        (document.querySelector('app-root') as any).fatal = {message: 'broken'};
    });
    await expect(page.getByRole('button', {name: 'Erase everything'})).toBeVisible();
    await fireNative(page, 'App', 'appStateChange', {isActive: false}); // the user leaves, someone else opens Lens
    await fireNative(page, 'App', 'appStateChange', {isActive: true});
    await expect(page.getByRole('button', {name: 'Unlock'})).toBeVisible();
    await expect(page.getByRole('button', {name: 'Erase everything'})).toHaveCount(0);
});

test('J.2 During a restore that replaces the library, Back, "+" and a share change nothing', async ({page}) => {
    await openWithDoc(page, 1, {pick: [BACKUP], share: [PHOTO]});
    // A share at start opened the editor: leave it. This test shares again later.
    await page.goto('/#/settings');
    await page.evaluate(() => {
        // A slow phone: the restore takes a few seconds.
        const cap = (window as any).Capacitor, orig = cap.nativePromise;
        cap.nativePromise = async (p: string, m: string, o: any) => {
            if (p === 'Filesystem' && m === 'writeFile') await new Promise((r) => setTimeout(r, 900));
            return orig(p, m, o);
        };
    });
    await page.getByText('Restore Backup').click();
    await page.getByPlaceholder('Password').fill('fixture-2026-11');
    await page.getByRole('button', {name: 'Restore', exact: true}).click();
    await page.getByRole('button', {name: 'Replace my library'}).click({timeout: 30_000});
    await expect(page.getByText('Unpacking library...')).toBeVisible();

    await pressBack(page);
    await page.evaluate(() => (document.querySelector('#MainScanBtn') as HTMLElement).click());
    await shareToLens(page);
    await expect(page.getByText('Lens is still working. Share the photo again when it is done.')).toBeVisible();
    await expect(page).toHaveURL(/#\/settings/);
    await expect(page.locator('settings-page')).toBeVisible();

    await expect(page.getByText(/Restore complete/).first()).toBeVisible({timeout: 60_000});
    await pressBack(page);
    await expect(page).toHaveURL(/#\/library/); // and afterwards everything works again
});

test('J.3 The clean-up at start leaves a page alone that is being saved at that moment', async ({page}) => {
    await openWithDoc(page, 1, {pick: [PHOTO]});
    await page.evaluate(() => {
        // The clean-up runs right after each page file is written, before the page is in the list.
        const cap = (window as any).Capacitor, orig = cap.nativePromise;
        (window as any).__cleanUps = 0;
        cap.nativePromise = async (p: string, m: string, o: any) => {
            const result = await orig(p, m, o);
            if (p === 'Filesystem' && m === 'writeFile' && /^docs\/.*\/pages\//.test(o.path)) {
                await (window as any).triggerStorageAudit();
                (window as any).__cleanUps++;
            }
            return result;
        };
    });
    await page.goto('/#/scan');
    await page.getByRole('button', {name: 'Import a photo'}).click();
    await expect(page.getByTestId('editor-loading')).toBeHidden({timeout: 30_000});
    await page.getByRole('button', {name: 'Save Scan'}).click();
    await expect(page.getByTestId('scan-strip').getByRole('button', {name: 'Edit page'})).toHaveCount(1, {timeout: 30_000});
    expect(await page.evaluate(() => (window as any).__cleanUps)).toBeGreaterThan(0);
    const pages = (await nativeFiles(page)).filter(f => /^DATA\/docs\/.*\/pages\//.test(f));
    expect(pages).toHaveLength(2); // the old page and the new one
});

test('J.4 A text being corrected is not thrown away for a shared photo', async ({page}) => {
    await openWithDoc(page, 1);
    await page.goto('/#/doc/d1');
    await page.getByRole('button', {name: 'Text', exact: true}).click();
    await page.getByRole('button', {name: 'Correct the text'}).click();
    await page.locator('doc-page textarea').fill('hello, corrected');
    await page.evaluate(() => {
        const cap = (window as any).Capacitor, orig = cap.nativePromise;
        cap.nativePromise = (p: string, m: string, o: any) => (p === 'ShareIn' && m === 'take' ? Promise.resolve({items: [{uri: 'content://x/picked-0'}], refused: 0}) : orig(p, m, o));
    });
    await shareToLens(page);
    await expect(page.getByText('Save or close this page first, then share the photo again.')).toBeVisible();
    await expect(page.locator('doc-page textarea')).toHaveValue('hello, corrected');
});

test('J.5 A photo shared while other photos are being added does not open, and says so', async ({page}) => {
    await fakeAndroid(page, {pick: [PHOTO, PHOTO, PHOTO], share: [PHOTO]});
    await page.goto('/#/library');
    await expect(page.locator('page-editor')).toBeVisible({timeout: 30_000}); // the share at start
    await page.goto('/#/library');
    await page.goto('/#/scan');
    await page.getByRole('button', {name: 'Import a photo'}).click();
    await page.waitForFunction(() => (document.querySelector('scan-page') as any)?.busy);
    await shareToLens(page);
    await expect(page.getByText('Lens is still working. Share the photo again when it is done.')).toBeVisible();
    await expect(page.locator('page-editor')).toContainText(/1 of 3|1\s*\/\s*3/, {timeout: 60_000});
});

test('J.7 Photos that could not be opened are named when the others open in the editor', async ({page}) => {
    await fakeAndroid(page, {pick: [PHOTO, 'package.json', PHOTO]});
    await page.goto('/#/scan');
    await page.getByRole('button', {name: 'Import a photo'}).click();
    await expect(page.locator('page-editor')).toBeVisible({timeout: 30_000});
    await expect(page.getByText(/could not be opened: 1 of 3/i)).toBeVisible();
});

test('J.8 "+" opens the scanner again after the user closed it', async ({page}) => {
    await fakeAndroid(page, {scan: []});
    await page.goto('/#/library');
    const opened = async () => (await nativeCalls(page, 'DocumentScanner')).length;
    await page.locator('#MainScanBtn').click();
    await expect.poll(opened).toBe(1);
    await expect(page.getByRole('button', {name: 'Start Scanner'})).toBeEnabled();
    await page.locator('#MainScanBtn').click();
    await expect.poll(opened).toBe(2);
});

test('J.9 Photos above the page limit are counted, not called "not a photo"', async ({page}) => {
    await fakeAndroid(page, {share: [PHOTO, PHOTO], shareTooMany: 10});
    await page.goto('/#/library');
    await expect(page.getByText('A document has at most 50 pages. Photos left out: 10.', {exact: false})).toBeVisible({timeout: 30_000});
    await expect.poll(async () => (await nativeFiles(page)).filter((f) => f.includes('/pages/')).length, {timeout: 30_000}).toBe(2);
});

test('J.10 Page pictures keep coming while the text of a long document is read', async ({page}) => {
    await openWithDoc(page, 12);
    await page.evaluate(() => {
        const cap = (window as any).Capacitor, orig = cap.nativePromise;
        cap.nativePromise = async (p: string, m: string, o: any) => {
            if (p === 'Filesystem' && m === 'readFile') await new Promise((r) => setTimeout(r, 60));
            return orig(p, m, o);
        };
    });
    await page.goto('/#/doc/d1');
    await expect(page.locator('doc-page')).toBeVisible();
    // Every finished page tells this screen to load again, faster than all pictures can be read.
    await page.evaluate(() => { (window as any).__t = setInterval(() => (document.querySelector('doc-page') as any)?.onChanged(), 200); });
    await expect.poll(() => page.locator('doc-page img').count(), {timeout: 15_000}).toBe(12);
    await page.evaluate(() => clearInterval((window as any).__t));
});
