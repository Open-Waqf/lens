// Layout rules from the design review of January 2027, in English and Arabic.
import {expect, test, type Page} from './support/test';
import {fakeAndroid} from './support/native-fake';

async function open(page: Page, lang: 'en' | 'ar', hash: string) {
    await page.addInitScript((l) => {
        localStorage.setItem('sahifah.welcomeSeen', '1');
        localStorage.setItem('sahifah.locale', l);
    }, lang);
    await fakeAndroid(page);
    await page.goto('/#/library');
    await expect(page.locator('library-page')).toBeVisible();
    await page.evaluate(() => new Promise<void>((res) => {
        const q = indexedDB.open('sahifah-lens');
        q.onsuccess = () => {
            const tx = q.result.transaction(['docs'], 'readwrite');
            tx.objectStore('docs').put({id: 'a', title: 'Bill', folder: 'Invoices', tags: [], pageIds: [], createdAt: 1, updatedAt: 2});
            tx.objectStore('docs').put({id: 'b', title: 'Lease', folder: null, tags: [], pageIds: [], createdAt: 1, updatedAt: 1});
            tx.oncomplete = () => { q.result.close(); res(); };
        };
    }));
    await page.reload();
    await page.goto(hash);
}

for (const lang of ['en', 'ar'] as const) {
    test(`320 wide, selecting (${lang}): every button on one line, inside the screen, 44 high`, async ({page}) => {
        await page.setViewportSize({width: 320, height: 640});
        await open(page, lang, '/#/library');
        await page.getByTitle(lang === 'en' ? 'Select' : 'تحديد', {exact: true}).click();
        await page.locator('library-page h3').first().click();
        const buttons = page.locator('library-page .sticky button');
        await expect(buttons).toHaveCount(3);
        for (const b of await buttons.all()) {
            const box = (await b.boundingBox())!;
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(320);
            expect(box.height).toBeGreaterThanOrEqual(44);
            expect(box.height).toBeLessThan(50); // two lines would be higher
        }
    });

    test(`Phone on its side (${lang}): both Scan buttons are above the bottom bar`, async ({page}) => {
        await page.setViewportSize({width: 740, height: 360});
        await open(page, lang, '/#/scan');
        const nav = (await page.locator('nav').boundingBox())!;
        for (const b of await page.locator('scan-page button').all()) {
            const box = (await b.boundingBox())!;
            expect(box.y + box.height).toBeLessThanOrEqual(nav.y);
        }
    });
}

test('Move offers the folders as buttons, and "No folder" only when it changes something', async ({page}) => {
    await open(page, 'en', '/#/library');
    await page.getByTitle('Select', {exact: true}).click();
    await page.locator('library-page h3', {hasText: 'Lease'}).click();
    await page.getByRole('button', {name: 'Move Selected To Folder'}).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button')).toHaveText(['Invoices', 'New folder…', 'Cancel']);
    await dialog.getByRole('button', {name: 'Invoices'}).click();
    await expect(page.locator('library-page').getByRole('button', {name: 'Invoices'})).toHaveCount(2);
});

test('The lock screen is dark on a phone in light mode', async ({page}) => {
    await page.emulateMedia({colorScheme: 'light'});
    await open(page, 'en', '/#/library');
    const colour = await page.evaluate(async () => {
        const lock = document.body.appendChild(document.createElement('auth-lock')) as any;
        await lock.updateComplete;
        return getComputedStyle(lock.shadowRoot.querySelector('.overlay')).backgroundColor;
    });
    expect(colour).toBe('rgb(2, 6, 23)');
});

test('Arabic letters are never spaced apart', async ({page}) => {
    await open(page, 'ar', '/#/settings');
    await expect(page.locator('settings-page h2').first()).toBeVisible();
    const spaced = await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => !['normal', '0px'].includes(getComputedStyle(e).letterSpacing)).length);
    expect(spaced).toBe(0);
});

test('Phone on its side with its navigation buttons at the right: nothing is under them', async ({page}) => {
    await page.setViewportSize({width: 740, height: 360});
    await open(page, 'en', '/#/library');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride' as any, {insets: {right: 48, rightMax: 48}} as any);
    for (const hash of ['#/library', '#/scan', '#/settings', '#/doc/a']) {
        await page.evaluate((h) => { location.hash = h; }, hash);
        await expect(page.locator(hash.includes('doc') ? 'doc-page' : `${hash.slice(2)}-page`)).toBeVisible();
        const controls = page.locator('button:visible, a:visible, input:visible, select:visible');
        await expect(controls.first()).toBeVisible();
        for (const c of await controls.all()) {
            const box = (await c.boundingBox())!;
            expect(box.x + box.width, `${hash}: ${await c.evaluate((e) => e.outerHTML.slice(0, 90))}`).toBeLessThanOrEqual(740 - 48);
        }
    }
});
