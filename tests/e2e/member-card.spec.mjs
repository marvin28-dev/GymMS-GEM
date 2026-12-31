import { test, expect } from '@playwright/test';
import { registerGym, addStaff, call, signIn } from './support/session.mjs';

const avatar = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#364863"/><circle cx="50" cy="35" r="22" fill="#edc78b"/><circle cx="50" cy="98" r="36" fill="#edc78b"/></svg>'
);
for (const photo of [null, avatar]) {
  test('the desk scans the expanded QR ' + (photo ? 'with a centered photo' : 'without a photo and requests a PIN'), async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Uses Chromium canvas captureStream');
    const owner = await registerGym();
    const member = await call('POST', '/members', { token: owner.token, body: {
      photo, firstName: 'Awa', lastName: 'Card', city: 'Douala', region: 'Littoral', language: 'fr',
      startDate: '2025-01-01', endDate: '2035-01-01', accessCode: '62431',
    } });
    await page.goto('/' + owner.gymCode + '/login');
    await expect(page.getByRole('button', { name: 'Member sign-in' })).toHaveCount(0);
    await page.goto('/' + owner.gymCode + '/member');
    await page.locator('[name=memberCode]').fill(member.memberCode);
    await page.locator('[name=pin]').fill('62431');
    await page.locator('form button:not([type=button])').click();
    await expect(page.getByRole('button', { name: 'Imprimer la carte' })).toBeVisible();
    await page.getByRole('button', { name: 'Agrandir la carte' }).click();
    const large = page.getByRole('dialog').getByRole('img', { name: 'QR' });
    await expect(large).toBeVisible();
    expect((await large.boundingBox()).width).toBeGreaterThan(180);
    const portrait = page.getByRole('dialog').getByRole('img', { name: 'Awa Card' });
    if (photo) {
      await expect(portrait).toBeVisible();
      await portrait.evaluate(img => img.decode());
      // Measure both elements in the same frame while the dialog opens.
      const [qr, face] = await large.evaluate((image, photo) => [
        image.getBoundingClientRect().toJSON(), photo.getBoundingClientRect().toJSON(),
      ], await portrait.elementHandle());
      expect(Math.abs(face.x + face.width / 2 - qr.x - qr.width / 2)).toBeLessThan(1);
      expect(Math.abs(face.y + face.height / 2 - qr.y - qr.height / 2)).toBeLessThan(1);
    } else {
      await expect(portrait).toHaveCount(0);
    }
    // Capture the rendered pixels including the overlay, not just the QR source.
    const src = 'data:image/png;base64,' + (await large.screenshot()).toString('base64');
    await page.keyboard.press('Escape');
    await expect(large).toHaveCount(0);
    await page.getByRole('button', { name: 'Se d\u00e9connecter' }).click();
    await expect(page.getByRole('img', { name: 'QR' })).toHaveCount(0);
    await signIn(page, await addStaff(owner));
    await page.goto('/front-desk');
    await page.evaluate(url => {
      navigator.mediaDevices.getUserMedia = async () => {
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 512;
        const stream = canvas.captureStream(10);
        const draw = () => canvas.getContext('2d').drawImage(image, 0, 0, 512, 512);
        draw();
        setInterval(draw, 100);
        return stream;
      };
    }, src);
    await page.getByRole('button', { name: 'Scan QR code' }).click();
    if (!photo) {
      await page.locator('input[name=pin]').fill('62431');
      await page.getByRole('button', { name: 'OK', exact: true }).click();
    }
    await expect(page.getByRole('status').filter({ hasText: 'Awa Card' })).toBeVisible();
  });
}

test('owner edits staff language and the saved profile stays in French', async ({ page }) => {
  const owner = await registerGym();
  const staff = await addStaff(owner, { role: 'other', language: 'en', street: 'Rue de la Joie' });
  await signIn(page, owner);
  await page.goto('/staff/' + staff.id);
  await page.getByRole('button', { name: 'Edit' }).first().click();
  await page.getByPlaceholder('\u2022\u2022\u2022\u2022').fill(owner.accessCode);
  await page.getByRole('button', { name: 'Authorize' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('[data-language="fr"]').click();
  await dialog.getByRole('button', { name: 'Save Changes' }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Fran\u00e7ais', { exact: true }).first()).toBeVisible();
  expect((await call('GET', '/staff/' + staff.id, { token: owner.token })).language).toBe('fr');
});

test('desktop signup keeps both contacts below the support label', async ({ page }) => {
  await page.goto('/signup');
  const help = page.locator('[data-support]').filter({ hasText: '24/7 support' }).first();
  await expect(help).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const [label, email, phone] = await help.locator('p,a').evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect()));
  expect(email.y).toBeGreaterThan(label.y);
  expect(email.y).toBe(phone.y);
});

test('Other staff profile can load tasks, calendar and pay', async ({ page }) => {
  const owner = await registerGym();
  const other = await addStaff(owner, { role: 'other' });
  await signIn(page, other);
  const failed = [];
  page.on('response', response => {
    if (response.url().includes('/api/') && response.status() >= 400) failed.push(new URL(response.url()).pathname);
  });
  await page.goto('/my-profile');
  for (const text of ['Tasks', 'Calendar', 'Pay & Earnings']) {
    await page.getByText(text, { exact: true }).first().click();
    await expect(page.getByText(/may be incomplete/)).toHaveCount(0);
  }
  expect(failed).toEqual([]);
});

test('a password change signs out another open device', async ({ page }) => {
  const owner = await registerGym();
  await signIn(page, owner);
  await page.goto('/my-profile');
  await expect(page.getByRole('button', { name: 'Edit Profile' }).first()).toBeVisible();
  await call('POST', '/auth/change-password', { token: owner.token, body: { currentPassword: owner.password, newPassword: 'Test-replaced-13' } });
  await expect(page).toHaveURL(/login$/, { timeout: 20000 });
});

test('phone member portal shows the card first and supports optional email sign-in', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const owner = await registerGym();
  const email = 'phone@example.test';
  const member = await call('POST', '/members', { token: owner.token, body: {
    firstName: 'Ana', lastName: 'Gym', city: 'Douala', region: 'Littoral', language: 'en',
    accessCode: '61232', email, startDate: '2025-01-01', endDate: '2035-01-01',
  } });
  await page.goto('/' + owner.gymCode + '/member');
  await page.locator('[name=memberCode]').fill(member.memberCode);
  await page.locator('[name=pin]').fill('61232');
  await page.locator('form button:not([type=button])').click();
  await expect(page.getByRole('img', { name: 'QR' })).toBeVisible();
  await page.locator('summary').filter({ hasText: 'Set up email login' }).click();
  await page.locator('[name=email]').fill(email);
  await page.locator('[name=pin]').fill('61232');
  await page.locator('[name=newPassword]').fill('Sample-test-2026');
  await page.getByRole('button', { name: 'Set up email login' }).click();
  await expect(page.locator('summary').filter({ hasText: 'Change password' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('button', { name: 'Email' }).click();
  await page.locator('[name=email]').fill(email);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.locator('[name=password]').fill('Incorrect-test-2026');
  await page.locator('form button:not([type=button])').click();
  await expect(page.getByRole('alert')).toHaveText('Sign-in failed. Check your details and try again.');
  await page.locator('[name=password]').fill('Sample-test-2026');
  await page.locator('form button:not([type=button])').click();
  await expect(page.getByRole('img', { name: 'QR' })).toBeVisible();
  await expect(page.locator('summary')).toHaveCount(4);
  await expect(page).toHaveURL(new RegExp('/' + owner.gymCode + '/member$'));
  await expect(page.locator('#gem-card-print')).not.toContainText('2035');
  await expect(page.locator('#gem-card-print')).toContainText(member.memberCode);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download card' }).click();
  expect((await download).suggestedFilename()).toBe(member.memberCode + '.png');
  await page.locator('summary').filter({ hasText: 'Change password' }).click();
  await expect(page.locator('[name=password]')).toHaveCount(0);
  await page.locator('[name=pin]').fill('61232');
  await page.locator('[name=newPassword]').fill('Sample-changed-2026');
  await page.locator('form').getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByRole('status')).toContainText('Sign in again');
  await expect(page.locator('[name=memberCode]')).toBeVisible();
  await expect(page.getByRole('img', { name: 'QR' })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('member login shows progress for ID, email lookup and password checks', async ({ page }) => {
  const gym = await registerGym();
  await page.goto('/' + gym.gymCode + '/member');
  await page.locator('[name=memberCode]').fill('GEM-0001');
  await page.locator('[name=pin]').fill('12345');

  async function checkProgress(path, message, response) {
    let release;
    const hold = new Promise(resolve => { release = resolve; });
    await page.route('**/members/card/' + path, async route => {
      await hold;
      await route.fulfill(response);
    }, { times: 1 });
    const submit = page.locator('form button');
    await submit.click();
    try {
      await expect(submit).toBeDisabled();
      await expect(page.getByRole('status')).toHaveText(message);
    } finally { release(); }
    await expect(submit).toBeEnabled();
    await expect(page.getByRole('status')).toHaveCount(0);
  }
  const denied = { status: 401, json: { error: 'Invalid member credentials' } };
  await checkProgress('sign-in', 'Checking your details…', denied);
  await page.getByRole('button', { name: 'Email' }).click();
  await page.locator('[name=email]').fill('member@example.test');
  await checkProgress('lookup', 'Checking email…', { json: { hasPassword: true } });
  await page.locator('[name=password]').fill('Sample-password-1');
  await checkProgress('sign-in', 'Checking your details…', denied);
});
