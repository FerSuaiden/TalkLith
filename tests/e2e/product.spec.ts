import { test, expect } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import 'dotenv/config';
const email = 'talklith-e2e-' + Date.now() + '@example.test';
const password = 'test-password-1234';
test.afterAll(async () => {
  const db = new PrismaClient();
  const user = await db.user.findUnique({ where: { email } });
  if (user) {
    await db.session.deleteMany({ where: { userId: user.id } });
    await db.user.delete({ where: { id: user.id } });
  }
  await db.$disconnect();
});
test('marketing demo is explicitly illustrative and works on mobile', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Practice your interview answers out loud/ })).toBeVisible();
  await expect(page.getByLabel('Example report').getByText('Example report', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Moments to replay' }).click();
  await expect(page.getByText('3 filler words in 5 seconds')).toBeVisible();
  await page.getByRole('tab', { name: 'Checklist' }).click();
  await expect(page.getByText('Gives a specific example')).toBeVisible();
  await page.screenshot({ path: 'test-results/landing-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open menu' }).click();
  await expect(page.getByRole('link', { name: 'Example report', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Pricing', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pro', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/landing-mobile.png', fullPage: true });
});
test('real account, first-run home, practice list, preferences and audio recording', async ({
  page,
  context,
}) => {
  await page.goto('/signup');
  await page.getByLabel('Your name').fill('Alex Test');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  // consent is given once, here, instead of before every recording
  await page.getByRole('checkbox', { name: /I agree to the Terms/ }).check();
  await page.getByRole('button', { name: 'Create your free account' }).click();
  await expect(page).toHaveURL('/dashboard');
  await expect(page.getByRole('heading', { name: 'Welcome, Alex.' })).toBeVisible();
  await expect(page.getByText('Start here')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Start my first practice' })).toHaveAttribute('href', '/practice/tell-your-story');
  await page.screenshot({ path: 'test-results/dashboard-desktop.png', fullPage: true });
  await page.goto('/practice');
  await expect(page.getByRole('heading', { name: 'Job interviews', exact: true })).toBeVisible();
  // free users see Pro exercises marked and routed to the plan, not hidden
  await expect(page.getByRole('link', { name: /Why this role\?/ })).toHaveAttribute('href', '/settings?upgrade=exercise#plan');
  await expect(page.getByRole('link', { name: /Read & explain/ }).last()).toHaveAttribute('href', '/explain');
  await page.goto('/programs');
  await expect(page).toHaveURL('/practice');
  await page.goto('/settings');
  await page.getByLabel('Weekly practice goal').selectOption('4');
  await page.getByRole('button', { name: 'Save preferences' }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Weekly practice goal')).toHaveValue('4');
  await expect(
    page.getByText(
      'Subscription payments are not enabled in this environment. No payment will be taken.',
    ),
  ).toBeVisible();
  await context.grantPermissions(['microphone', 'camera']);
  await page.goto('/practice/tell-your-story');
  await page.getByRole('button', { name: 'Audio only', exact: true }).click();
  await expect(page.getByText('Tell me about yourself and what makes this next step the right one for you.', { exact: false }).first()).toBeVisible();
  // one click: the microphone opens and a 3-second countdown starts, no preparation step
  await page.getByRole('button', { name: 'Start recording' }).click();
  await expect(page.getByRole('button', { name: 'Finish recording' })).toBeEnabled({
    timeout: 15000,
  });
  await page.getByRole('button', { name: 'Finish recording' }).click();
  await expect(page.getByRole('heading', { name: 'Get your feedback' })).toBeVisible();
  const availability = await (await page.request.get('/api/status')).json();
  if (availability.analysis) {
    await expect(page.getByRole('button', { name: 'Get my feedback' })).toBeEnabled();
  } else {
    await expect(
      page.getByText('AI analysis is not available in this environment yet.'),
    ).toBeVisible();
  }
  await expect(page.locator('audio')).toHaveJSProperty('paused', true);
  await expect(page.getByRole('link', { name: 'Save recording' })).toHaveAttribute(
    'href',
    /^blob:/,
  );
  await page.screenshot({ path: 'test-results/recording-review.png', fullPage: true });
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await page.getByRole('button', { name: 'Camera + audio' }).click();
  await page.getByLabel(/Measure eye contact/).check();
  await page.getByRole('button', { name: 'Start recording' }).click();
  await expect(page.getByText('Eye contact ready. Look at the camera during the countdown.', { exact: true })).toBeVisible({
    timeout: 20000,
  });
  await expect(page.locator('.camera-preview')).toHaveJSProperty('paused', false);
  await expect(page.getByRole('button', { name: 'Finish recording' })).toBeEnabled({
    timeout: 15000,
  });
  await page.getByRole('button', { name: 'Finish recording' }).click();
  await expect(page.locator('.playback-video')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/dashboard');
  await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible();
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('link', { name: 'Progress' }).click();
  await expect(page.getByRole('heading', { name: 'Progress', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Trends' })).toBeVisible();
  await expect
    .poll(() => page.locator('.sidebar').evaluate((sidebar) => sidebar.getBoundingClientRect().right))
    .toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/history-mobile.png', fullPage: true });
});
test('protected routes require login and unauthenticated APIs reject access', async ({
  page,
  request,
}) => {
  await page.goto('/dashboard');
  await expect(page).toHaveURL('/login');
  const response = await request.get('/api/sessions/another-users-id');
  expect(response.status()).toBe(401);
});
