import { expect, test } from '@playwright/test'

import { accedi } from './utenti'

/*
 * The sidebar's groups fold (Dany, 28/11/2026): the title is a button, the choice lives in a cookie
 * per device, the lit page stays in view and a number on a folded group keeps the reminders visible.
 */
test('i gruppi della barra laterale si riducono e la scelta resta', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await accedi(page, 'admin')
  await page.goto('/')
  const laterale = page.locator('aside')

  const team = page.getByTestId('gruppo-Team')
  await expect(team).toHaveAttribute('aria-expanded', 'true')
  await expect(laterale.locator('[data-tour="nav-/commissions"]')).toBeVisible()

  await team.click()
  await expect(team).toHaveAttribute('aria-expanded', 'false')
  await expect(laterale.locator('[data-tour="nav-/commissions"]')).toHaveCount(0)
  // the other groups are untouched
  await expect(page.getByTestId('gruppo-Marketing')).toHaveAttribute('aria-expanded', 'true')

  // the choice survives a reload (cookie read by the server: no flash)
  await page.reload()
  await expect(page.getByTestId('gruppo-Team')).toHaveAttribute('aria-expanded', 'false')
  await expect(laterale.locator('[data-tour="nav-/commissions"]')).toHaveCount(0)

  // a folded group still shows the page you are on
  await page.goto('/commissions')
  await expect(laterale.locator('[data-tour="nav-/commissions"]')).toBeVisible()
  await expect(laterale.locator('[data-tour="nav-/commissions"]')).toHaveAttribute('aria-current', 'page')

  // unfolding brings the whole group back
  await page.getByTestId('gruppo-Team').click()
  await expect(page.getByTestId('gruppo-Team')).toHaveAttribute('aria-expanded', 'true')
  await expect(laterale.locator('[data-tour="nav-/setting"]')).toBeVisible()

  // shrunk to icons the groups do not fold: every item shows again
  await page.getByTestId('gruppo-Team').click()
  await page.getByTestId('sidebar-toggle').click()
  await expect(laterale.locator('[data-tour="nav-/setting"]')).toBeVisible()
  await page.getByTestId('sidebar-toggle').click()
  await page.getByTestId('gruppo-Team').click()
})
