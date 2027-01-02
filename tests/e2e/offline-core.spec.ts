import {expect, test, type Download, type Page} from './support/test';
import fs from 'fs';
import path from 'path';

const MOCK_IMAGE_BASE64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function readDownloadBuffer(download: Download, fallbackFilePath: string): Promise<Buffer> {
    let downloadPath: string | null = null;
    try {
        downloadPath = await download.path();
    } catch {
        downloadPath = null;
    }
    if (downloadPath) {
        return fs.readFileSync(downloadPath);
    }
    await download.saveAs(fallbackFilePath);
    return fs.readFileSync(fallbackFilePath);
}

async function exportBackupBuffer(page: Page, password: string): Promise<Buffer> {
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            const downloadPromise = page.waitForEvent('download', {timeout: 10000});
            await page.locator('button:has-text("Export Backup")').click();
            await page.getByPlaceholder('Password').fill(password);
            await page.getByRole('button', {name: 'Export', exact: true}).click();
            const download = await downloadPromise;
            const failure = await download.failure();
            if (failure) {
                lastError = new Error(`Download failed: ${failure}`);
                continue;
            }
            return await readDownloadBuffer(
                download,
                path.join(test.info().outputDir, download.suggestedFilename() || `offline-core-attempt-${attempt + 1}.slbk`)
            );
        } catch (e) {
            lastError = e;
        }
    }
    throw new Error(`Could not export backup after retries: ${String(lastError)}`);
}

function isLocalHost(url: string): boolean {
    try {
        const u = new URL(url);
        return u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    } catch {
        return false;
    }
}

test.beforeEach(async ({context, page}) => {
    let externalAttemptCount = 0;

    await context.route('**/*', route => {
        const url = route.request().url();
        if (isLocalHost(url)) {
            void route.continue();
            return;
        }
        externalAttemptCount++;
        void route.abort('blockedbyclient');
    });

    await page.addInitScript(() => {
        window.localStorage.setItem('sahifah.welcomeSeen', '1');
        window.localStorage.setItem('sahifah.enableOcr', '0');
        (window as any).__offlineExternalAttempts = 0;
        (window as any).Capacitor = {isNativePlatform: () => false, platform: 'web'};
        (window as any).navigator.mediaDevices.getUserMedia = async () => new MediaStream();
        // Force deterministic download fallback instead of Web Share behavior.
        try {
            Object.defineProperty(navigator, 'share', {value: undefined, configurable: true});
            Object.defineProperty(navigator, 'canShare', {value: undefined, configurable: true});
        } catch {
        }
    });

    await page.exposeFunction('recordExternalAttempt', () => {
        externalAttemptCount++;
    });

    await page.addInitScript(() => {
        window.addEventListener('error', (ev) => {
            const msg = (ev as ErrorEvent).message || '';
            if (msg.toLowerCase().includes('network')) {
                (window as any).__offlineExternalAttempts++;
            }
        });
    });

    await page.goto('/#/scan');

    // stash counter getter for assertions inside tests
    (test.info() as any).externalAttemptCountRef = () => externalAttemptCount;
});

test('core flow works offline and does not attempt external network', async ({page}) => {
    test.setTimeout(120000);

    const importBtn = page.locator('button').filter({hasText: /Import/i});
    await expect(importBtn).toBeVisible({timeout: 15000});

    const chooserPromise = page.waitForEvent('filechooser');
    await importBtn.click();
    const chooser = await chooserPromise;
    await chooser.setFiles({
        name: 'offline-core.png',
        mimeType: 'image/png',
        buffer: Buffer.from(MOCK_IMAGE_BASE64, 'base64')
    });

    await expect(page.locator('page-editor')).toBeVisible({timeout: 15000});
    // Set the crop once the editor has loaded and looked for edges, or it resets it.
    await expect(page.getByTestId('editor-loading')).toBeHidden({timeout: 15000});
    await page.evaluate(() => {
        const el = document.querySelector('page-editor') as any;
        if (!el) return;
        el.quad = [
            {x: 10, y: 10},
            {x: 490, y: 10},
            {x: 490, y: 490},
            {x: 10, y: 490}
        ];
        el.requestUpdate();
    });
    const saveBtn = page.getByRole('button', {name: /Save Scan/i});
    await expect(saveBtn).toBeEnabled({timeout: 10000});
    await saveBtn.click();
    await expect(page.locator('page-editor')).toBeHidden({timeout: 15000});
    await expect(page.locator('[data-testid=scan-strip] button[aria-label="Edit page"]')).toHaveCount(1, {timeout: 10000});

    await page.goto('/#/library');
    await expect(page.getByText('No scans yet')).not.toBeVisible({timeout: 10000});
    await page.locator('input[placeholder*="Search"]').fill('scan');

    await page.goto('/#/settings');
    const backupBuffer = await exportBackupBuffer(page, 'offline123');

    await page.getByRole('button', {name: 'Erase everything'}).click();
    // Erasing ends with a page reload: wait for it, or the next steps run on the old page.
    const reloaded = page.waitForEvent('load', {timeout: 30000});
    await page.getByRole('dialog').getByRole('button', {name: 'Erase everything'}).click();
    await reloaded;

    await page.waitForURL(/#\/settings/, {timeout: 15000});
    await page.goto('/#/library');
    await expect(page.getByText('No scans yet')).toBeVisible({timeout: 10000});

    await page.goto('/#/settings');
    const restoreChooserPromise = page.waitForEvent('filechooser');
    await page.locator('text=Restore Backup').click();
    const restoreChooser = await restoreChooserPromise;
    await restoreChooser.setFiles({
        name: 'offline-core.slbk',
        mimeType: 'application/octet-stream',
        buffer: backupBuffer
    });
    await expect(page.getByPlaceholder('Password')).toBeVisible({timeout: 10000});
    await page.getByPlaceholder('Password').fill('offline123');
    await page.getByRole('button', {name: 'Restore', exact: true}).click();
    await page.getByRole('button', {name: 'Add to my library'}).click({timeout: 10000});
    await expect(page.getByText('Restore complete! You can return to the Library.')).toBeVisible({timeout: 30000});

    await page.goto('/#/library');
    await expect(page.getByText('No scans yet')).not.toBeVisible({timeout: 10000});
    await page.locator('input[placeholder*="Search"]').fill('scan');

    const externalCount = (test.info() as any).externalAttemptCountRef() as number;
    expect(externalCount).toBe(0);

    const runtimeNetworkErrors = await page.evaluate(() => (window as any).__offlineExternalAttempts || 0);
    expect(runtimeNetworkErrors).toBe(0);
});
