import { test, expect } from '@playwright/test';
import { registerGym, signIn, call } from './support/session.mjs';

test('package actions stay inside the panel and prices stay together as the window narrows', async ({ page }) => {
  const owner = await registerGym();
  for (const isVisitor of [false, true]) {
    await call('POST', '/packages', { token: owner.token, body: {
      name: isVisitor ? 'Visitor test' : 'VIP', access: 'Full Access', price: 30000,
      sessions: isVisitor ? '5' : 'Unlimited', duration: '1 Months', durationDays: 30,
      dayPassPrice: 1000, status: 'active', isVisitor,
    } });
  }
  await signIn(page, owner);
  await page.goto('/packages');
  for (const name of ['VIP','Visitor test']) {
    if (name !== 'VIP') await page.getByRole('button', { name: 'Visitor Bundles' }).click();
    for (const width of [1440, 1080, 980, 790, 769]) {
      await page.setViewportSize({ width, height: 850 });
      const row = page.getByRole('row').filter({ hasText: name });
      await expect(row).toBeVisible();
      const bounds = await row.evaluate(el => {
        const panel = el.closest('.package-table');
        const action = el.querySelector('button').getBoundingClientRect();
        const price = [...el.cells].find(cell => cell.textContent.replace(/[^0-9]/g, '') === '30000');
        return {
          fits: panel.scrollWidth <= panel.clientWidth + 1 && action.right <= panel.getBoundingClientRect().right,
          nowrap: !!price && getComputedStyle(price).whiteSpace === 'nowrap',
          visible: [...el.cells].every(cell => cell.getBoundingClientRect().width > 0),
        };
      });
      expect(bounds, name + ' at ' + width).toEqual({ fits: true, nowrap: true, visible: true });
    }
  }
});

test('owner can search recycled members and staff separately from Settings', async ({ page }) => {
  const owner = await registerGym();
  const token = owner.token;
  const m = await call('POST', '/members', { token, body: {
    firstName: 'Marie', lastName: 'Example', city: 'Douala', region: 'Littoral', status: 'cancelled',
  } });
  await signIn(page, owner);
  await page.goto('/members');
  await expect(page.getByRole('button', { name: 'Recycle bin' })).toHaveCount(0);
  await expect(page.getByText('Marie Example')).toHaveCount(0);
  await page.getByRole('button', { name: /All Members/ }).first().click();
  await expect(page.getByText('Marie Example').first()).toBeVisible();
  await call('POST', '/members/recycle/' + m.id, { token, body: { action: 'disable' } });
  await call('POST', '/members/recycle/' + m.id, { token, body: { action: 'recycle' } });
  await page.goto('/settings?section=recycle');
  const search = page.getByRole('searchbox', { name: 'Search by name, ID or role' });
  await expect(page.getByRole('button', { name: 'Restore' })).toBeVisible();
  await search.fill('no-match');
  await expect(page.getByRole('button', { name: 'Restore' })).toHaveCount(0);
  await search.fill(m.memberCode);
  await expect(page.getByRole('button', { name: 'Restore' })).toBeVisible();
  await page.getByRole('button', { name: 'Staff (0)' }).click();
  await expect(search).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Restore' })).toHaveCount(0);
});

test('email tab shows the correct gym and asks for PIN before setting the first password', async ({ page }) => {
  const owner = await registerGym({ gymName: 'Uptown Fitness' });
  const email = 'portal-first@example.test';
  const plan = await call('POST', '/packages', { token: owner.token, body: {
    name: 'Special plan', access: 'Full Access', price: 30000, dayPassPrice: 500,
    durationDays: 30, duration: '1 Months', sessions: 'Unlimited',
  } });
  await call('POST', '/members', { token: owner.token, body: {
    firstName: 'Eve', lastName: 'Card', email, city: 'Douala', region: 'Littoral',
    packageId: plan.id, accessCode: '71512', startDate: '2025-01-01', endDate: '2035-01-01',
  } });
  await page.goto('/g_' + owner.user.gymId + '/member');
  await expect(page.getByText('Uptown Fitness')).toBeVisible();
  await expect(page.getByText(/Bonamoussadi/)).toBeVisible();
  await page.getByRole('button', { name: 'Email' }).click();
  await page.locator('[name=email]').fill(email);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.locator('[name=pin]').fill('71512');
  await page.locator('[name=newPassword]').fill('Example-Password-13');
  await page.getByRole('button', { name: 'Create password' }).click();
  await expect(page.getByText('Special plan')).toBeVisible();
  await expect(page.locator('#gem-card-print')).not.toContainText('Special plan');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#gem-card-print img[alt=QR]')).toBeVisible();
  await expect(page.getByText('Special plan')).not.toBeVisible();
});

test('older bookmarks retain the original gym during a backend rollout', async ({ page }) => {
  const owner = await registerGym();
  const member = await call('POST', '/members', { token: owner.token, body: {
    firstName: 'Eva', lastName: 'Test', city: 'Douala', region: 'Littoral', accessCode: '53121',
  } });
  await page.route('**/members/card/lookup', route => route.fulfill({ status: 401, json: { error: 'Unauthorized' } }));
  await page.goto('/' + owner.gymCode + '/member');
  await page.locator('[name=memberCode]').fill(member.memberCode);
  await page.locator('[name=pin]').fill('53121');
  await page.locator('form button').click();
  await expect(page.getByRole('img', { name: 'QR' })).toBeVisible();
  await page.goto('/g_' + owner.user.gymId + '/member');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.locator('[name=memberCode]')).toHaveCount(0);
});
