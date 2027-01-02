import {expect, test} from './support/test';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => {
        window.localStorage.setItem('sahifah.welcomeSeen', '1');
        (window as any).Capacitor = {isNativePlatform: () => false, platform: 'web'};
        (window as any).navigator.mediaDevices.getUserMedia = async () => new MediaStream();
    });
    // Use a longer timeout for initial load
    await page.goto('/', { waitUntil: 'networkidle' });
});

async function readDocFolder(page: import('./support/test').Page, docId: string): Promise<string | null> {
    return await page.evaluate(async (id) => {
        const req = indexedDB.open('sahifah-lens');
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
            req.onerror = () => reject(req.error ?? new Error('DB open failed'));
            req.onsuccess = () => resolve(req.result);
        });
        const folder = await new Promise<string | null>((resolve, reject) => {
            const tx = db.transaction(['docs'], 'readonly');
            const r = tx.objectStore('docs').get(id);
            r.onsuccess = () => resolve((r.result?.folder ?? null) as string | null);
            r.onerror = () => reject(r.error ?? new Error('Doc read failed'));
        });
        db.close();
        return folder;
    }, docId);
}

test('Search and Folder Cascade', async ({page}) => {
    // 1. Create a document with specific text and folder
    await page.goto('#/scan');
    const importBtn = page.locator('button').filter({hasText: /Import/i});
    await expect(importBtn).toBeVisible({timeout: 15000});

    const fileChooserPromise = page.waitForEvent('filechooser');
    await importBtn.click();
    const fileChooser = await fileChooserPromise;
    
    const imagePath = path.join(__dirname, '../test-images/page1.jpg');
    const imageBuffer = fs.readFileSync(imagePath);

    await fileChooser.setFiles({
        name: 'test.jpg',
        mimeType: 'image/jpeg',
        buffer: imageBuffer
    });
    
    // Wait for editor to appear and button to be enabled
    // Increased timeout because OCR/Processing might take a second
    const saveBtn = page.locator('button').filter({hasText: /Save/i});
    await expect(saveBtn).toBeEnabled({timeout: 15000});
    await saveBtn.click();
    await expect(page.locator('page-editor')).not.toBeVisible({timeout: 10000});

    // 2. Edit doc title and folder in the document page
    await page.goto('#/library');
    await expect(page.locator('h3', {hasText: /Scan/i}).first()).toBeVisible({timeout: 10000});
    await page.locator('h3', {hasText: /Scan/i}).first().click();
    
    await page.waitForURL('**/#/doc/**');
    const docId = page.url().split('/doc/')[1];
    // The document page's own title field (the library's search box can still be on screen).
    const titleInput = page.locator('doc-page input').first();
    await titleInput.fill('Searchable Doc');
    await titleInput.dispatchEvent('change');
    
    // Folder: More, then pick from a short list or make a new one (no text field in the menu).
    await page.getByTestId('btn-more').click();
    await page.getByTestId('btn-folder').click();
    await page.getByRole('button', {name: 'New folder…'}).click();
    await page.getByPlaceholder('e.g. Finance').fill('Taxes');
    await page.getByRole('button', {name: 'Move', exact: true}).click();
    await page.getByTestId('btn-more').click();
    await expect(page.getByTestId('btn-folder')).toContainText('Taxes');
    await page.locator('[role=dialog]').locator('button', {hasText: 'Cancel'}).click();
    
    // 3. Search finds the document by its new title and by its folder
    await page.goto('#/library');
    const searchInput = page.getByPlaceholder(/Search docs/i);
    await searchInput.fill('Searchable');
    await expect(page.locator('h3', {hasText: 'Searchable Doc'})).toBeVisible({timeout: 5000});
    await searchInput.fill('Taxes');
    await expect(page.locator('h3', {hasText: 'Searchable Doc'})).toBeVisible({timeout: 5000});

    // 4. Test Folder Cascade Deletion
    await searchInput.fill('');
    await page.locator('button[title="Show by folder"]').click();
    
    await expect(page.locator('h2', {hasText: /Taxes/i})).toBeVisible();
    await page.locator('button[title="Remove folder"]').click();
    
    // Confirm modal
    await expect(page.getByText('Remove folder?')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', {name: 'Remove folder'}).click();
    
    await expect(page.locator('h2', {hasText: /Taxes/i})).not.toBeVisible();
    await expect(page.locator('h2', {hasText: /No folder/i})).toBeVisible({timeout: 10000});
    await expect.poll(async () => await readDocFolder(page, docId)).toBeNull();

    // 5. Regression check: doc still accessible after unsorting
    await page.locator('button[title="Show by folder"]').click();

    const docInLibrary = page.locator('h3').first();
    await expect(docInLibrary).toBeVisible({timeout: 15000});
    await docInLibrary.click();
    
    await page.waitForURL('**/#/doc/**');
    await page.getByTestId('btn-more').click();
    await expect(page.getByTestId('btn-folder')).toContainText('No folder');
});
