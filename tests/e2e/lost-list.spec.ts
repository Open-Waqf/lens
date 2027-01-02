// The list of documents (IndexedDB) is gone but the page files are still there.
// Nothing may delete those pages until the user has recovered them or erased everything.
// Each test failed before its fix (Jan 2027).
import {expect, test} from './support/test';
import {fakeAndroid, nativeFiles} from './support/native-fake';
import fs from 'node:fs';
import type {Page} from '@playwright/test';

const PAGE = fs.readFileSync('tests/fixtures/backups/lens-0.5.0-2026-11.slbk').subarray(0, 64).toString('base64');
const OLD = ['DATA/docs/old1/pages/p1.jpg', 'DATA/docs/old1/pages/p2.jpg', 'DATA/docs/old1/thumbs/p1.jpg', 'DATA/docs/old1/thumbs/p2.jpg'];
const FLAG = 'sahifah.storageRisk.indexMissing';
const BACKUP = 'tests/fixtures/backups/lens-0.5.0-2026-11.slbk';

const lostPages = () => Object.fromEntries(OLD.map((p) => [p, PAGE]));

/** Waits for the clean-up at start, then runs it once more: both must have decided by now. */
async function cleanUp(page: Page) {
    await page.waitForFunction(() => !!(window as any).triggerStorageAudit);
    await page.waitForTimeout(1500);
    await page.evaluate(() => (window as any).triggerStorageAudit());
}

/** A document the user has scanned since the list was lost. */
async function putNewDoc(page: Page) {
    await page.evaluate(async () => {
        const idb = await new Promise<IDBDatabase>((res) => { const q = indexedDB.open('sahifah-lens'); q.onsuccess = () => res(q.result); });
        await new Promise<void>((res) => {
            const tx = idb.transaction(['docs', 'pages'], 'readwrite');
            tx.objectStore('docs').put({id: 'new1', title: 'My contract', folder: 'Work', tags: [], pageIds: ['n1'], createdAt: 1, updatedAt: 1});
            tx.objectStore('pages').put({id: 'n1', docId: 'new1', imagePath: 'docs/new1/pages/n1.jpg', thumbPath: 'docs/new1/thumbs/n1.jpg', width: 1, height: 1, rotation: 0, createdAt: 1, ocrStatus: 'done', words: []});
            tx.oncomplete = () => res();
        });
        idb.close();
    });
}

async function readDocs(page: Page): Promise<Array<{id: string; title: string; folder: string | null; pageIds: string[]}>> {
    return page.evaluate(async () => {
        const idb = await new Promise<IDBDatabase>((res) => { const q = indexedDB.open('sahifah-lens'); q.onsuccess = () => res(q.result); });
        const docs = await new Promise<any[]>((res) => { const q = idb.transaction('docs').objectStore('docs').getAll(); q.onsuccess = () => res(q.result); });
        idb.close();
        return docs;
    });
}

async function restore(page: Page, mode: string) {
    await page.goto('/#/settings');
    await page.getByText('Restore Backup').click();
    await page.getByPlaceholder('Password').fill('fixture-2026-11');
    await page.getByRole('button', {name: 'Restore', exact: true}).click();
    await page.getByRole('button', {name: mode}).click({timeout: 30_000});
}

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => localStorage.setItem('sahifah.welcomeSeen', '1'));
});

test('The first start after the list is lost keeps every page and offers to recover them', async ({page}) => {
    await fakeAndroid(page, {existingFiles: lostPages()});
    await page.goto('/#/library');
    await cleanUp(page);
    await expect(page.getByText('Your list of documents is missing', {exact: true})).toBeVisible();
    expect((await nativeFiles(page)).sort()).toEqual(OLD);
});

test('A new scan after the list is lost does not lead to the old pages being deleted', async ({page}) => {
    await fakeAndroid(page, {existingFiles: {...lostPages(), 'DATA/docs/new1/pages/n1.jpg': PAGE, 'DATA/docs/new1/thumbs/n1.jpg': PAGE}});
    await page.goto('/#/library');
    await expect(page.getByText('Your list of documents is missing', {exact: true})).toBeVisible({timeout: 10_000});
    await putNewDoc(page);
    await page.reload();
    await cleanUp(page);
    await expect(page.getByText('Your list of documents is missing', {exact: true})).toBeVisible();
    expect(await nativeFiles(page)).toEqual(expect.arrayContaining(OLD));
});

test('Recover brings the old pages back and leaves newer documents as they are', async ({page}) => {
    await fakeAndroid(page, {existingFiles: {...lostPages(), 'DATA/docs/new1/pages/n1.jpg': PAGE, 'DATA/docs/new1/thumbs/n1.jpg': PAGE}});
    await page.goto('/#/library');
    await expect(page.getByText('Your list of documents is missing', {exact: true})).toBeVisible({timeout: 10_000});
    await putNewDoc(page);
    await page.goto('/#/settings');
    await page.getByRole('button', {name: /Recover documents/}).click();
    await page.getByRole('button', {name: 'Recover', exact: true}).click();
    await expect(page.getByText(/Documents recovered|Recovery complete/)).toBeVisible({timeout: 10_000});

    const docs = await readDocs(page);
    expect(docs.find((d) => d.id === 'new1')).toMatchObject({title: 'My contract', folder: 'Work', pageIds: ['n1']});
    expect(docs.find((d) => d.id === 'old1')?.pageIds).toHaveLength(2);
    expect(await page.evaluate((k) => localStorage.getItem(k), FLAG)).toBeNull();
});

test('Restoring a backup with "Replace" keeps the pages that were not in any list', async ({page}) => {
    await fakeAndroid(page, {existingFiles: lostPages(), pick: [BACKUP]});
    await page.goto('/#/library');
    await expect(page.getByText('Your list of documents is missing', {exact: true})).toBeVisible({timeout: 10_000});
    await restore(page, 'Replace my library');
    await expect(page.getByText('Restore complete', {exact: false}).first()).toBeVisible({timeout: 60_000});
    await cleanUp(page);
    expect(await nativeFiles(page)).toEqual(expect.arrayContaining(OLD));
});

test('A backup that is cut off removes only what it wrote itself', async ({page}, info) => {
    const cut = info.outputPath('cut.slbk');
    fs.writeFileSync(cut, fs.readFileSync(BACKUP).subarray(0, 651762)); // between page 1 and page 2
    await fakeAndroid(page, {existingFiles: lostPages(), pick: [cut]});
    await page.goto('/#/library');
    await expect(page.getByText('Your list of documents is missing', {exact: true})).toBeVisible({timeout: 10_000});
    await restore(page, 'Add to my library');
    await expect(page.getByText(/incomplete: 1 of 2 pages/)).toBeVisible({timeout: 60_000});
    expect((await nativeFiles(page)).filter((f) => f.startsWith('DATA/docs/')).sort()).toEqual(OLD);
});

test('A damaged backup on an empty phone leaves no pages and no "list is missing" message', async ({page}, info) => {
    const broken = info.outputPath('broken.slbk');
    const whole = fs.readFileSync(BACKUP);
    fs.writeFileSync(broken, whole.subarray(0, whole.length - 64)); // page 1 arrives, then the file ends
    await fakeAndroid(page, {pick: [broken]});
    await page.goto('/#/library');
    await restore(page, 'Add to my library');
    await expect(page.getByText(/damaged or incomplete/)).toBeVisible({timeout: 60_000});
    expect((await nativeFiles(page)).filter((f) => f.startsWith('DATA/docs/'))).toEqual([]);
});
