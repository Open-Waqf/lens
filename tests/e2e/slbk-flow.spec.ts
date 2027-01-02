import {expect, test} from './support/test';
import fs from 'fs';
import {encryptStream} from '../../src/lib/crypto/pbe';

/** A backup file as Lens writes it, with any files inside. */
async function slbk(files: Record<string, Uint8Array>, password: string): Promise<Buffer> {
    const {zipSync} = await import('fflate');
    const zip = new Blob([new Uint8Array(zipSync(files))]).stream() as ReadableStream<Uint8Array>;
    const parts: Uint8Array[] = [];
    for await (const part of encryptStream(zip, password, {docCount: 1})) parts.push(part);
    return Buffer.concat(parts);
}

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => {
        window.localStorage.setItem('sahifah.welcomeSeen', '1');
        (window as any).Capacitor = {isNativePlatform: () => false, platform: 'web'};
    });
    await page.goto('/#/settings');
});

test('SLBK export downloads a .slbk file', async ({page}) => {
    const downloadPromise = page.waitForEvent('download');

    await page.locator('button:has-text("Export Backup")').click();
    await page.getByPlaceholder('Password').fill('secure123');
    await page.getByRole('button', {name: 'Export', exact: true}).click();

    const download = await downloadPromise;
    const filename = download.suggestedFilename();
    expect(filename.endsWith('.slbk')).toBe(true);
});

test('SLBK restore requires password', async ({page}) => {
    const downloadPromise = page.waitForEvent('download');
    await page.locator('button:has-text("Export Backup")').click();
    await page.getByPlaceholder('Password').fill('correct123');
    await page.getByRole('button', {name: 'Export', exact: true}).click();
    const download = await downloadPromise;
    const backupPath = await download.path();
    if (!backupPath) throw new Error('Missing backup file path');

    const chooserPromise = page.waitForEvent('filechooser');
    await page.locator('text=Restore Backup').click();
    const chooser = await chooserPromise;
    const backupBuffer = fs.readFileSync(backupPath);
    await chooser.setFiles({
        name: 'restore-wrong-pass.slbk',
        mimeType: 'application/octet-stream',
        buffer: backupBuffer
    });

    await expect(page.getByPlaceholder('Password')).toBeVisible({timeout: 10000});
    await page.getByPlaceholder('Password').fill('wrong-password');
    await page.getByRole('button', {name: 'Restore', exact: true}).click();

    await expect(page.getByText('Incorrect password.')).toBeVisible({timeout: 20000});

    await page.goto('/#/library');
    await expect(page.getByText('No scans yet')).toBeVisible({timeout: 10000});
});

test('SLBK restore rejects corrupted backup with specific error and no partial write', async ({page}) => {
    const downloadPromise = page.waitForEvent('download');
    await page.locator('button:has-text("Export Backup")').click();
    await page.getByPlaceholder('Password').fill('correct123');
    await page.getByRole('button', {name: 'Export', exact: true}).click();
    const download = await downloadPromise;
    const backupPath = await download.path();
    if (!backupPath) throw new Error('Missing backup file path');

    const backupBuffer = fs.readFileSync(backupPath);
    const cutoff = Math.max(16, backupBuffer.length - 64);
    const corrupted = backupBuffer.subarray(0, cutoff);

    // A document already in the library: "Replace" with a corrupt backup must not lose it.
    await page.goto('/#/library');
    await page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve) => { const q = indexedDB.open('sahifah-lens'); q.onsuccess = () => resolve(q.result); });
        await new Promise<void>((resolve) => {
            const tx = db.transaction(['docs'], 'readwrite');
            tx.objectStore('docs').put({id: 'keep_me', title: 'Keep me', folder: null, tags: [], pageIds: [], createdAt: 1, updatedAt: 1});
            tx.oncomplete = () => resolve();
        });
        db.close();
    });
    await page.goto('/#/settings');

    const chooserPromise = page.waitForEvent('filechooser');
    await page.locator('text=Restore Backup').click();
    const chooser = await chooserPromise;
    await chooser.setFiles({
        name: 'restore-corrupted.slbk',
        mimeType: 'application/octet-stream',
        buffer: corrupted
    });

    await expect(page.getByPlaceholder('Password')).toBeVisible({timeout: 10000});
    await page.getByPlaceholder('Password').fill('correct123');
    await page.getByRole('button', {name: 'Restore', exact: true}).click();
    // The damage is at the end of the file, so it is found only after the mode question.
    await page.getByRole('button', {name: 'Replace my library'}).click({timeout: 15000});

    await expect(page.getByText('This backup file is damaged or incomplete. Your library was not changed.')).toBeVisible({timeout: 10000});

    await page.goto('/#/library');
    await expect(page.getByText('Keep me')).toBeVisible({timeout: 10000});
});

test('SLBK restore rejects unsupported future version backup', async ({page}) => {
    const downloadPromise = page.waitForEvent('download');
    await page.locator('button:has-text("Export Backup")').click();
    await page.getByPlaceholder('Password').fill('correct123');
    await page.getByRole('button', {name: 'Export', exact: true}).click();
    const download = await downloadPromise;
    const backupPath = await download.path();
    if (!backupPath) throw new Error('Missing backup file path');

    const backupBuffer = fs.readFileSync(backupPath);
    const futureVersion = Buffer.from(backupBuffer);
    // Version bytes are big-endian at offsets 4..5.
    futureVersion[4] = 0x00;
    futureVersion[5] = 0x04;

    const chooserPromise = page.waitForEvent('filechooser');
    await page.locator('text=Restore Backup').click();
    const chooser = await chooserPromise;
    await chooser.setFiles({
        name: 'restore-unsupported-version.slbk',
        mimeType: 'application/octet-stream',
        buffer: futureVersion
    });

    await expect(page.getByPlaceholder('Password')).toBeVisible({timeout: 10000});
    await page.getByPlaceholder('Password').fill('correct123');
    await page.getByRole('button', {name: 'Restore', exact: true}).click();

    await expect(page.getByText('This backup version is not supported.')).toBeVisible({timeout: 10000});

    await page.goto('/#/library');
    await expect(page.getByText('No scans yet')).toBeVisible({timeout: 10000});
});

for (const [label, metadata] of [['empty metadata', '{}'], ['metadata that is not JSON', 'not json {']] as const) {
    test(`SLBK restore of a damaged backup (${label}) says so clearly and changes nothing`, async ({page}) => {
        // Regression (Nov 2026): a backup without docs/pages lists failed with a raw
        // "Cannot read properties of undefined (reading 'length')".
        const {strToU8} = await import('fflate');
        const buffer = await slbk({'metadata.json': strToU8(metadata)}, 'correct123');

        const chooserPromise = page.waitForEvent('filechooser');
        await page.locator('text=Restore Backup').click();
        await (await chooserPromise).setFiles({name: 'damaged.slbk', mimeType: 'application/octet-stream', buffer});
        await page.getByPlaceholder('Password').fill('correct123');
        await page.getByRole('button', {name: 'Restore', exact: true}).click({timeout: 10000});

        await expect(page.getByText('This is not a Lens backup, or it is damaged.', {exact: false})).toBeVisible({timeout: 10000});
        await expect(page.getByText(/Cannot read properties|JSON|Unexpected token/)).toHaveCount(0);
        await expect(page.getByRole('button', {name: 'Add to my library'})).toHaveCount(0);
    });
}

// Nov 2026 deep dive: the backup format has no end marker and the zip is read entry by
// entry, so a backup cut off at a chunk boundary used to restore "cleanly" with pages
// missing. In "Replace my library" the old library was already gone.
test('SLBK restore refuses a backup cut off between two pages, and changes nothing', async ({page}) => {
    const fs = await import('node:fs');
    const whole = fs.readFileSync('tests/fixtures/backups/lens-0.5.0-2026-11.slbk');
    // Byte 651762 is a chunk boundary: metadata.json and page 1 are before it, page 2 after.
    const cut = whole.subarray(0, 651762);

    const chooserPromise = page.waitForEvent('filechooser');
    await page.locator('text=Restore Backup').click();
    await (await chooserPromise).setFiles({name: 'cut.slbk', mimeType: 'application/octet-stream', buffer: Buffer.from(cut)});
    await page.getByPlaceholder('Password').fill('fixture-2026-11');
    await page.getByRole('button', {name: 'Restore', exact: true}).click();
    await page.getByRole('button', {name: 'Replace my library'}).click({timeout: 30_000});

    await expect(page.getByText(/incomplete: 1 of 2 pages/)).toBeVisible({timeout: 60_000});
    await page.goto('/#/library');
    await expect(page.getByText('No scans yet')).toBeVisible({timeout: 10_000});
});

test('A backup that lists a page it does not contain is refused', async ({page}) => {
    const {strToU8} = await import('fflate');
    const meta = {
        docs: [{id: 'd1', title: 'Half', folder: null, tags: [], createdAt: 1, updatedAt: 1, pageIds: ['p1', 'p2']}],
        pages: [
            {id: 'p1', docId: 'd1', imagePath: 'docs/d1/pages/p1.jpg', thumbPath: 'docs/d1/thumbs/p1.jpg', width: 1, height: 1, rotation: 0, createdAt: 1},
            {id: 'p2', docId: 'd1', imagePath: 'docs/d1/pages/p2.jpg', thumbPath: 'docs/d1/thumbs/p2.jpg', width: 1, height: 1, rotation: 0, createdAt: 1},
        ],
    };
    const buffer = await slbk({
        'metadata.json': strToU8(JSON.stringify(meta)),
        'docs/d1/pages/p1.jpg': new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
        'docs/d1/thumbs/p1.jpg': new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
    }, 'correct123');
    const chooserPromise = page.waitForEvent('filechooser');
    await page.locator('text=Restore Backup').click();
    await (await chooserPromise).setFiles({name: 'half.slbk', mimeType: 'application/octet-stream', buffer});
    await page.getByPlaceholder('Password').fill('correct123');
    await page.getByRole('button', {name: 'Restore', exact: true}).click({timeout: 10_000});
    await page.getByRole('button', {name: 'Add to my library'}).click({timeout: 10_000});
    await expect(page.getByText(/incomplete: 1 of 2 pages/)).toBeVisible({timeout: 10_000});
    await page.goto('/#/library');
    await expect(page.getByText('No scans yet')).toBeVisible();
});

// A plain zip is not encrypted and not signed: anyone can make one. Lens only ever gave out
// .slbk files, so since Jan 2027 it only reads those.
for (const password of ['', 'anything']) {
    test(`A plain zip is refused ${password ? 'with' : 'without'} a password`, async ({page}) => {
        const {zipSync, strToU8} = await import('fflate');
        const doc = {id: 'd1', title: 'Planted', folder: null, tags: [], createdAt: 1, updatedAt: 1, pageIds: []};
        const buffer = Buffer.from(zipSync({'metadata.json': strToU8(JSON.stringify({docs: [doc], pages: []}))}));
        await expect(page.locator('#restore-input')).toHaveAttribute('accept', '.slbk');
        await page.locator('#restore-input').setInputFiles({name: 'plain.zip', mimeType: 'application/zip', buffer});
        await page.getByPlaceholder('Password').fill(password);
        await page.getByRole('button', {name: 'Restore', exact: true}).click();
        await expect(page.getByText(password ? 'This is not a Lens backup, or it is damaged.' : 'Password is required for .slbk backups.')).toBeVisible({timeout: 10_000});
        await expect(page.getByRole('button', {name: 'Add to my library'})).toHaveCount(0);
    });
}
