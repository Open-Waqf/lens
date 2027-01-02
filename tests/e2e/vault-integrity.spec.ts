import {expect, test} from './support/test';

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => {
        window.localStorage.setItem('sahifah.welcomeSeen', '1');
        const now = Date.now; // two hours later: the clean-up leaves files younger than an hour alone
        Date.now = () => now() + 2 * 60 * 60 * 1000;
        (window as any).Capacitor = {isNativePlatform: () => false, platform: 'web'};
    });
    await page.goto('/#/settings');
});

test('Vault Integrity: Danger Zone reveal works', async ({page}) => {
    const dangerZone = page.locator('#DangerZone');
    await expect(dangerZone).toBeVisible();

    // One red button; the final warning dialog is the confirmation (no word to type).
    await expect(dangerZone.getByRole('button', {name: 'Erase everything'})).toBeEnabled();
    await expect(dangerZone.locator('input')).toHaveCount(0);
});

test('Vault Integrity: a leftover file is deleted when the library has documents', async ({page}) => {
    const left = () => page.evaluate(async () => {
        const docs = await (await (navigator.storage as any).getDirectory()).getDirectoryHandle('docs', {create: true});
        return docs.getFileHandle('orphan.jpg').then(() => true, () => false);
    });
    await page.evaluate(async () => {
        const idb = await new Promise<IDBDatabase>((res) => { const q = indexedDB.open('sahifah-lens'); q.onsuccess = () => res(q.result); });
        await new Promise<void>((res) => {
            const tx = idb.transaction('docs', 'readwrite');
            tx.objectStore('docs').put({id: 'd1', title: 'A document', folder: null, tags: [], pageIds: [], createdAt: 1, updatedAt: 1});
            tx.oncomplete = () => res();
        });
        idb.close();
        const docs = await (await (navigator.storage as any).getDirectory()).getDirectoryHandle('docs', {create: true});
        const file = await (await docs.getFileHandle('orphan.jpg', {create: true}) as any).createWritable();
        await file.write(new Uint8Array([1, 2, 3]));
        await file.close();
    });
    expect(await left()).toBe(true);
    await page.evaluate(() => (window as any).triggerStorageAudit());
    expect(await left()).toBe(false);
});

// Jan 2027: with an empty list, every page looks like a leftover. The clean-up used to win
// the race against the check at start, and deleted them.
test('Vault Integrity: page files are kept when the list of documents is empty', async ({page}) => {
    const left = () => page.evaluate(async () => {
        const docs = await (await (navigator.storage as any).getDirectory()).getDirectoryHandle('docs', {create: true});
        return docs.getFileHandle('page.jpg').then(() => true, () => false);
    });
    await page.evaluate(async () => {
        const docs = await (await (navigator.storage as any).getDirectory()).getDirectoryHandle('docs', {create: true});
        const file = await (await docs.getFileHandle('page.jpg', {create: true}) as any).createWritable();
        await file.write(new Uint8Array([1, 2, 3]));
        await file.close();
    });
    await page.evaluate(() => (window as any).triggerStorageAudit());
    expect(await left()).toBe(true);
    await page.reload();
    await expect(page.getByText('Your list of documents is missing', {exact: true})).toBeVisible({timeout: 10_000});
    await expect(page.getByRole('button', {name: /Recover documents/})).toBeVisible();
    await expect(page.getByTestId('run-storage-audit-btn')).toHaveCount(0); // it would offer to delete the pages
    await page.evaluate(() => (window as any).triggerStorageAudit());
    expect(await left()).toBe(true);
});

test('Vault Integrity: the erase button says "Erasing" only while it erases', async ({page}) => {
    await page.getByText('Restore Backup').waitFor();
    await page.evaluate(() => { (document.querySelector('settings-page') as any).busy = true; });
    await expect(page.locator('#DangerZone').getByRole('button', {name: 'Erase everything'})).toBeDisabled();
});
