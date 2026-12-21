// play-link.spec.ts: the website shows a Google Play link; the Android app does not.
import {expect, test} from './support/test';
import {fakeAndroid} from './support/native-fake';

const PLAY = 'https://play.google.com/store/apps/details?id=org.openwaqf.lens';

test.beforeEach(async ({page}) => {
    await page.addInitScript(() => localStorage.setItem('sahifah.welcomeSeen', '1'));
});

test('the website shows the Google Play link in the empty library and in Settings', async ({page}) => {
    await page.goto('/#/library');
    await expect(page.getByTestId('play-link')).toHaveAttribute('href', PLAY);
    await page.goto('/#/settings');
    await expect(page.getByTestId('play-link')).toHaveAttribute('href', PLAY);
});

test('the Android app shows no Google Play link @phone', async ({page}) => {
    await fakeAndroid(page);
    await page.goto('/#/library');
    await expect(page.locator('#MainScanBtn')).toBeVisible();
    await expect(page.getByTestId('play-link')).toHaveCount(0);
    await page.goto('/#/settings');
    await expect(page.getByRole('heading', {level: 1})).toBeVisible();
    await expect(page.getByTestId('play-link')).toHaveCount(0);
});
