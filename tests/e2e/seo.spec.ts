// seo.spec.ts: what a search engine reads. The title says what the app does, and each
// language is a page of its own (its canonical address matches public/sitemap.xml).
import {expect, test} from './support/test';

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => localStorage.setItem('sahifah.welcomeSeen', '1'));
});

test('the home page names what the app does and is its own canonical page', async ({page}) => {
    await page.goto('/#/library');
    await expect(page).toHaveTitle('Sahifah Lens: free document scanner, offline, no ads');
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://lens.open-waqf.org/');
    await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /Free document scanner/);
});

test('/?lang=ar is an Arabic page of its own', async ({page}) => {
    await page.goto('/?lang=ar#/library');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page).toHaveTitle(/عدسة الصحيفة: ماسح ضوئي مجاني/);
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://lens.open-waqf.org/?lang=ar');
    await expect(page.locator('link[rel=canonical]')).toHaveCount(1);
});

test('the sitemap lists both language pages', async ({request}) => {
    const xml = await (await request.get('/sitemap.xml')).text();
    expect(xml).toContain('<loc>https://lens.open-waqf.org/</loc>');
    expect(xml).toContain('<loc>https://lens.open-waqf.org/?lang=ar</loc>');
});
