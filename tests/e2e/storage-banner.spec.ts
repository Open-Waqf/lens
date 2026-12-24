import {expect, test, type Page} from './support/test';

const BANNER = 'Your browser may delete these documents';

async function addDoc(page: Page) {
    await page.evaluate(() => new Promise<void>((resolve) => {
        const r = indexedDB.open('sahifah-lens');
        r.onsuccess = () => {
            const tx = r.result.transaction(['docs'], 'readwrite');
            tx.objectStore('docs').put({id: 'd1', title: 'Letter', folder: null, tags: [], pageIds: [], createdAt: 1, updatedAt: 1});
            tx.oncomplete = () => resolve();
        };
    }));
}

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => {
        window.localStorage.setItem('sahifah.welcomeSeen', '1');
        const key = '__e2e.storageBanner.initDone';
        if (window.localStorage.getItem(key) !== '1') {
            window.localStorage.removeItem('sahifah.storageBanner.dismissed');
            window.localStorage.setItem(key, '1');
        }
        (window as any).Capacitor = {isNativePlatform: () => false, platform: 'web'};
    });
    await page.goto('/#/library');
    await expect(page.locator('library-page')).toBeVisible();
});

test('storage banner can be dismissed and stays hidden after reload', async ({page}) => {
    await addDoc(page);
    await page.reload();
    await expect(page.getByText(BANNER)).toBeVisible({timeout: 10000});
    await page.getByTestId('dismiss-storage-banner').click();
    await expect(page.getByText(BANNER)).not.toBeVisible({timeout: 10000});

    await page.reload();
    await expect(page.getByText(BANNER)).not.toBeVisible({timeout: 10000});
});

// Dec 2026: a first visit showed a warning about losing documents before there was any.
test('storage banner is not shown while the library is empty, and comes with the first document', async ({page}) => {
    await expect(page.getByText('No scans yet')).toBeVisible({timeout: 10000});
    await page.waitForTimeout(800);
    await expect(page.getByText(BANNER)).toHaveCount(0);
    await addDoc(page);
    await page.goto('/#/settings');
    await expect(page.getByText(BANNER)).toBeVisible({timeout: 10000});
});
