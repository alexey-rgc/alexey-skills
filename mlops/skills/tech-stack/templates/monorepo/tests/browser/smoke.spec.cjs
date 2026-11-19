// Visit the project's main preview route and check its expected user-visible result.
const { test, expect } = require('@playwright/test')

test('main preview journey', async ({ page }) => {
  const url = new URL(process.env.TEST_SMOKE_PATH || '/', process.env.TEST_APP_URL)
  if (url.origin !== new URL(process.env.TEST_APP_URL).origin) throw new Error('Invalid smoke path')
  const heading = process.env.TEST_SMOKE_HEADING
  if (!heading) throw new Error('Set TEST_SMOKE_HEADING to the expected accessible heading')
  const bypass = process.env.TEST_VERCEL_BYPASS
  if (bypass) {
    await page.request.get(url.origin, {
      headers: { 'x-vercel-protection-bypass': bypass, 'x-vercel-set-bypass-cookie': 'true' },
      maxRedirects: 0,
    })
  }
  const response = await page.goto(url.href)
  expect(response?.ok()).toBe(true)
  await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
})
