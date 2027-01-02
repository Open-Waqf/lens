// dec-2026-fixes.spec.ts: one test per fault found in the deep dive of 24 December 2026.
// Each one failed before its fix. The Android ones are in android.spec.ts (A.25 to A.30).
import fs from 'node:fs';
import path from 'node:path';
import {expect, test, type Page} from './support/test';

const PHOTO = path.resolve('tests/fixtures/photos/french-invoice.jpg');

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => localStorage.setItem('sahifah.welcomeSeen', '1'));
});

/** Import files one tap, 'good' = a photo, 'bad' = a file that is not a picture. */
async function importFiles(page: Page, kinds: Array<'good' | 'bad'>) {
    await page.goto('/#/scan?new=1');
    const chooser = page.waitForEvent('filechooser');
    await page.locator('button').filter({hasText: /Import/i}).click();
    const good = fs.readFileSync(PHOTO);
    await (await chooser).setFiles(kinds.map((k, i) => ({name: `${k}-${i}.jpg`, mimeType: 'image/jpeg', buffer: k === 'good' ? good : Buffer.from('not a picture')})));
}

async function rows(page: Page, table: 'docs' | 'pages'): Promise<any[]> {
    return page.evaluate((t) => new Promise((resolve) => {
        const r = indexedDB.open('sahifah-lens');
        r.onsuccess = () => {
            const all = r.result.transaction([t]).objectStore(t).getAll();
            all.onsuccess = () => resolve(all.result);
        };
    }), table);
}

async function addDoc(page: Page, doc: Record<string, unknown>) {
    await page.goto('/#/library');
    await expect(page.locator('library-page')).toBeVisible();
    await page.evaluate((d) => new Promise<void>((resolve) => {
        const r = indexedDB.open('sahifah-lens');
        r.onsuccess = () => {
            const tx = r.result.transaction(['docs'], 'readwrite');
            tx.objectStore('docs').put({folder: null, tags: [], pageIds: [], createdAt: 1, updatedAt: 1, ...d});
            tx.oncomplete = () => resolve();
        };
    }), doc);
    await page.reload();
}

test('E.1 Text of a page is shown as text in search results, never as HTML', async ({page}) => {
    await addDoc(page, {id: 'h1', title: 'Letter', searchIndex: 'before <h1>BIG</h1> after'});
    const search = page.getByPlaceholder(/Search/);
    await search.fill('BIG');
    await expect(page.locator('library-page b')).toHaveText('BIG');
    await expect(page.locator('library-page')).toContainText('before <h1>BIG</h1> after');
    await search.fill('<h1>nothing');
    await expect(page.locator('library-page b')).toHaveText('<h1>nothing');
});

test('E.2 Save stays off until the page is stored, so a second tap cannot store it twice', async ({page}) => {
    await page.addInitScript(() => {
        const orig = FileSystemFileHandle.prototype.createWritable;
        FileSystemFileHandle.prototype.createWritable = async function (...args: any[]) {
            await new Promise((r) => setTimeout(r, 1500)); // a slow phone
            return (orig as any).apply(this, args);
        };
        (window as any).__saves = 0;
        window.addEventListener('page-editor-save', () => (window as any).__saves++, true);
    });
    await importFiles(page, ['good']);
    await expect(page.getByTestId('editor-loading')).toBeHidden({timeout: 30_000});
    await page.getByRole('button', {name: 'Save Scan'}).click();
    await expect.poll(() => page.evaluate(() => (window as any).__saves), {timeout: 30_000}).toBe(1);
    await expect(page.locator('page-editor')).toBeVisible();
    await expect(page.getByRole('button', {name: 'Save Scan'})).toBeDisabled();
    await page.evaluate(() => (document.querySelector('page-editor') as any).onSave()); // the second tap
    await expect(page.locator('page-editor')).toBeHidden({timeout: 30_000});
    expect(await rows(page, 'pages')).toHaveLength(1);
});

test('E.3 One photo that cannot be opened does not stop the others', async ({page}) => {
    await importFiles(page, ['good', 'bad', 'good']);
    await expect(page.locator('page-editor')).toContainText(/1 of 2|1\s*\/\s*2/, {timeout: 60_000});
    expect(await rows(page, 'pages')).toHaveLength(2);
});

test('E.4 When no photo can be opened, no empty document stays in the library', async ({page}) => {
    await importFiles(page, ['bad', 'bad']);
    await expect(page.locator('scan-page .text-red-200, scan-page [class*="bg-red"]').first()).toBeVisible({timeout: 30_000});
    expect(await rows(page, 'docs')).toHaveLength(0);
});

test('E.5 When edge detection crashes, the whole photo stays and Save works', async ({page}) => {
    await page.addInitScript(() => {
        const orig = Worker.prototype.postMessage;
        Worker.prototype.postMessage = function (msg: any, ...rest: any[]) {
            if (msg?.type === 'detect') {
                setTimeout(() => this.dispatchEvent(new ErrorEvent('error', {message: 'out of memory'})), 50);
                return;
            }
            return (orig as any).call(this, msg, ...rest);
        };
    });
    await importFiles(page, ['good']);
    await expect(page.getByTestId('editor-loading')).toBeHidden({timeout: 14_000});
    await page.getByRole('button', {name: 'Save Scan'}).click();
    await expect(page.locator('page-editor')).toBeHidden({timeout: 30_000});
    expect(await rows(page, 'pages')).toHaveLength(1);
});

test('E.6 A script error does not cover a working screen with the "erase everything" page', async ({page}) => {
    await page.goto('/#/library');
    await expect(page.locator('library-page')).toBeVisible();
    await page.evaluate(() => { setTimeout(() => { throw new Error('a tap that failed'); }, 0); });
    await expect(page.locator('toast-notification')).toContainText(/./);
    await expect(page.getByRole('heading', {name: 'Library'})).toBeVisible();
    await expect(page.getByText('Something went wrong', {exact: true})).toHaveCount(0);
    await expect(page.getByRole('button', {name: 'Erase everything'})).toHaveCount(0);
});

test('E.7 The document page does not read its thumbnails again while OCR runs', async ({page}) => {
    await importFiles(page, ['good']);
    await expect(page.getByTestId('editor-loading')).toBeHidden({timeout: 30_000});
    await page.getByRole('button', {name: 'Save Scan'}).click();
    await expect(page.locator('page-editor')).toBeHidden({timeout: 30_000});
    await page.getByTestId('btn-done').click();
    const thumb = page.locator('doc-page [data-page-card-id] img');
    await expect(thumb).toBeVisible();
    const src = await thumb.getAttribute('src');
    for (let i = 0; i < 3; i++) {
        await page.evaluate(() => window.dispatchEvent(new CustomEvent('sahifah-library-changed'))); // what each OCR step causes
        await page.waitForTimeout(150);
    }
    expect(await thumb.getAttribute('src')).toBe(src);
    expect(await thumb.evaluate((img: HTMLImageElement) => img.naturalWidth), 'the picture is still there').toBeGreaterThan(0);
});

test('E.8 Editing a saved page does not sharpen or resize it again', async ({page}) => {
    await page.addInitScript(() => {
        (window as any).__saveJobs = [];
        const orig = Worker.prototype.postMessage;
        Worker.prototype.postMessage = function (msg: any, ...rest: any[]) {
            if (typeof msg?.id === 'string' && msg.id.startsWith('save')) (window as any).__saveJobs.push({sharpen: msg.sharpenAmount, w: msg.outW, h: msg.outH});
            return (orig as any).call(this, msg, ...rest);
        };
    });
    await importFiles(page, ['good']);
    await expect(page.getByTestId('editor-loading')).toBeHidden({timeout: 30_000});
    await page.getByRole('button', {name: 'Save Scan'}).click();
    await expect(page.locator('page-editor')).toBeHidden({timeout: 30_000});
    const saved = (await rows(page, 'pages'))[0];
    // Once from the scan result screen, once from the document.
    await page.getByTestId('scan-strip').getByRole('button', {name: 'Edit page'}).click();
    await expect(page.getByTestId('editor-loading')).toBeHidden({timeout: 30_000});
    await page.getByRole('button', {name: 'Save Scan'}).click();
    await expect(page.locator('page-editor')).toBeHidden({timeout: 30_000});
    await page.getByTestId('btn-done').click();
    await page.getByRole('button', {name: 'Open page 1'}).first().click();
    await page.getByRole('button', {name: 'Edit page'}).click();
    await expect(page.getByTestId('editor-loading')).toBeHidden({timeout: 30_000});
    await page.getByRole('button', {name: 'Save Scan'}).click();
    await expect(page.locator('page-editor')).toBeHidden({timeout: 30_000});
    const jobs = await page.evaluate(() => (window as any).__saveJobs);
    expect(jobs).toHaveLength(3);
    expect(jobs[0].sharpen, 'the first save of a photo is sharpened').toBeGreaterThan(0);
    for (const job of jobs.slice(1)) {
        expect(job.sharpen).toBe(0);
        expect(Math.abs(job.w - saved.width)).toBeLessThanOrEqual(2);
        expect(Math.abs(job.h - saved.height)).toBeLessThanOrEqual(2);
    }
});

