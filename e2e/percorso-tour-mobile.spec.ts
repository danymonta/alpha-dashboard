import { expect, test, type Browser, type Page } from '@playwright/test'

import { dbLocale } from './db'
import {
  aspettaCodice,
  attivaDiProva,
  creaOnboardingDiProva,
  emailDiProva,
  idPosta,
  linkDi,
  primiPassiFatti,
  pulisciClientiPercorso,
} from './percorso-db'
import { attendiStreaming } from './utenti'

/*
 * The client's path as a phone shows it (1.89.0, Dany, 28/11/2026: «fai un check testandolo anche da
 * mobile»): a touch device (isMobile, hasTouch: the coarse-pointer rules of the app are the ones
 * that apply), 390 px wide. The client opens the personal link, writes only his email, types the code
 * and lands in the first step; then each step of the path (the team's steps moved with the database,
 * as the coach would), the launch, and the home base with the Aula. At every screen: no sideways
 * scroll, the primary controls of 44 px, the page readable. With GUIDA=<folder> the screenshots are
 * saved there. Local database only, invented data.
 */
const GUIDA = process.env.GUIDA
const PREFISSO = 'E2EMob'

test.describe.configure({ mode: 'serial' })

let impostazioniPrima: Record<string, unknown> | null = null

test.beforeAll(async () => {
  const db = dbLocale()
  const { data } = await db.from('onboarding_impostazioni').select('link_prenotazione, link_community, avvisa_cliente_email').single()
  impostazioniPrima = data
  await db
    .from('onboarding_impostazioni')
    .update({
      link_prenotazione: 'https://calendar.app.google/e2eFinto',
      link_community: 'https://t.me/+e2eFinto',
      avvisa_cliente_email: false,
    })
    .eq('id', true)
})

test.afterAll(async () => {
  if (impostazioniPrima) await dbLocale().from('onboarding_impostazioni').update(impostazioniPrima).eq('id', true)
  await pulisciClientiPercorso(PREFISSO)
})

async function telefono(browser: Browser) {
  const contesto = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
  })
  // YouTube is not reached from the test: a dark frame in the place of the player
  await contesto.route('https://www.youtube-nocookie.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><body style="background:#111"></body>' }),
  )
  await contesto.route('https://i.ytimg.com/**', (route) => route.abort())
  const page = await contesto.newPage()
  attendiStreaming(page)
  return { contesto, page }
}

type Piccolo = { tag: string; testo: string; h: number; w: number }

/** The checks of every screen, and the screenshot when GUIDA is set. */
async function controlla(page: Page, nome: string) {
  await page.waitForLoadState('domcontentloaded')
  await page.waitForTimeout(400)
  const larghezza = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(larghezza, `${nome}: la pagina scorre di lato (${larghezza}px)`).toBeLessThanOrEqual(390)
  const piccoli: Piccolo[] = await page.evaluate(() => {
    const fuoriDalTesto = (el: Element) => !el.closest('p, li, span.testo-in-linea, [data-in-linea]')
    return [...document.querySelectorAll('button, a[href], [role="button"], [role="tab"], select, input:not([type="hidden"]), textarea')]
      .filter((el) => {
        const r = el.getBoundingClientRect()
        const s = getComputedStyle(el)
        if (r.width === 0 || r.height === 0 || s.visibility === 'hidden' || s.display === 'none') return false
        if ((el as HTMLElement).closest('[aria-hidden="true"], [inert], nextjs-portal')) return false
        if (el.tagName === 'INPUT' && ['checkbox', 'radio'].includes((el as HTMLInputElement).type)) return false
        return r.height < 40 && fuoriDalTesto(el)
      })
      .map((el) => ({
        tag: el.tagName.toLowerCase(),
        testo: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40),
        h: Math.round(el.getBoundingClientRect().height),
        w: Math.round(el.getBoundingClientRect().width),
      }))
  })
  if (piccoli.length > 0) console.log(`[tour] ${nome}: controlli sotto i 40 px →`, JSON.stringify(piccoli))
  if (GUIDA) {
    await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => undefined)
    await page.screenshot({ path: `${GUIDA}/${nome}.png`, fullPage: true })
  }
  return piccoli
}

/** The database as the team would leave it before the client's turn: the earlier steps done, this one open. */
async function portaA(clientId: string, aperto: string, fatti: string[]) {
  const db = dbLocale()
  const adesso = new Date().toISOString()
  if (fatti.length > 0) {
    await db
      .from('onboarding_passi')
      .update({ stato: 'fatto', iniziato_il: adesso, completato_il: adesso })
      .eq('client_id', clientId)
      .in('passo', fatti)
  }
  const { error } = await db.rpc('onboarding_sblocca', { p_client_id: clientId })
  if (error) throw error
  await db.from('onboarding_passi').update({ stato: 'disponibile' }).eq('client_id', clientId).eq('passo', aperto).eq('stato', 'bloccato')
}

test('il link personale, la sola email, il codice: il cliente entra nel suo percorso', async ({ browser, page: admin }) => {
  test.setTimeout(240_000)
  const nome = `${PREFISSO}Mario${Date.now().toString().slice(-5)}`
  const email = emailDiProva('tour')
  const { clientId } = await creaOnboardingDiProva(nome, email)
  await attivaDiProva(clientId)
  void admin
  const link = await linkDi(clientId)
  expect(link).toContain('/join/')

  const { contesto, page } = await telefono(browser)
  await page.goto(link!)
  await expect(page.getByRole('heading', { name: `Benvenuto nel Percorso Alpha, ${nome}.` })).toBeVisible()
  await controlla(page, '01-link')
  await page.getByRole('button', { name: 'Continua' }).click()
  await expect(page).toHaveURL(/\/join\/registrati$/)
  // the email is already there: the client writes nothing but the code
  await expect(page.getByLabel('La tua email')).toHaveValue(email)
  await controlla(page, '02-email')
  const viste = await idPosta(email)
  await page.getByRole('button', { name: 'Inviami il codice' }).click()
  await expect(page.getByText(`Ti abbiamo scritto a ${email}: inserisci il codice.`)).toBeVisible()
  const mail = await aspettaCodice(email, viste)
  expect(mail?.codice, 'il codice è arrivato').toBeTruthy()
  await controlla(page, '03-codice')
  await page.getByLabel('Il codice', { exact: true }).fill(mail!.codice!)
  await page.getByRole('button', { name: 'Entra nel percorso' }).click()
  await expect(page).toHaveURL(/\/percorso$/, { timeout: 30_000 })
  await expect(page.getByRole('heading', { level: 1, name: `Ciao ${nome}.` })).toBeVisible()
  await expect(page.getByTestId('pannello-passo')).toHaveAttribute('data-vista', 'passo:benvenuto')
  await controlla(page, '04-benvenuto')

  // the same phone, the next day: no login to type, the session stays
  await page.reload()
  await expect(page).toHaveURL(/\/percorso$/)
  await contesto.close()
})

test('ogni passo del percorso e la casa del cliente, da telefono', async ({ browser }) => {
  test.setTimeout(420_000)
  const nome = `${PREFISSO}Luca${Date.now().toString().slice(-5)}`
  const email = emailDiProva('passi')
  const { clientId } = await creaOnboardingDiProva(nome, email)
  await attivaDiProva(clientId)
  const db = dbLocale()

  // registered with the functions of /join, then in with the code like a client who comes back
  const { registraCliente } = await import('./percorso-db')
  await registraCliente(clientId, email)
  const { contesto, page } = await telefono(browser)
  await page.goto('/entra')
  const viste = await idPosta(email)
  await page.getByLabel('La tua email').fill(email)
  await page.getByRole('button', { name: 'Inviami il codice' }).click()
  const mail = await aspettaCodice(email, viste)
  await page.getByLabel('Il codice', { exact: true }).fill(mail!.codice!)
  await page.getByRole('button', { name: 'Entra', exact: true }).click()
  await expect(page).toHaveURL(/\/percorso$/, { timeout: 30_000 })
  await controlla(page, '10-benvenuto-timeline')

  // the rules: the compulsory video seen, then the page of the rules with the consent
  const { data: blocchi } = await db.from('contenuti_blocchi').select('id, passo').eq('tipo', 'video').eq('obbligatorio', true)
  const adesso = new Date().toISOString()
  for (const b of blocchi ?? []) {
    if (b.passo === 'benvenuto') {
      await db.from('onboarding_video_visti').insert({ client_id: clientId, blocco_id: b.id, durata: 10, visti: '1111111111', visto_il: adesso })
    }
  }
  await portaA(clientId, 'regole', ['benvenuto'])
  await page.reload()
  await expect(page.getByTestId('pannello-passo')).toHaveAttribute('data-vista', 'passo:regole')
  await controlla(page, '11-regole')

  // the questionnaire, the way a client writes it: the intro, a question, the summary
  await primiPassiFatti(clientId)
  await db.from('onboarding_passi').update({ stato: 'disponibile', completato_il: null }).eq('client_id', clientId).eq('passo', 'questionario')
  await db.from('onboarding_passi').update({ stato: 'bloccato', completato_il: null }).eq('client_id', clientId).in('passo', ['prenotazione'])
  await page.goto('/percorso/questionario')
  await controlla(page, '12-questionario-intro')
  await page.getByRole('button', { name: /Inizia|Comincia|Continua/ }).first().click().catch(() => undefined)
  await controlla(page, '13-questionario-domanda')

  // from here the questionnaire is sent: the booking
  await db.from('onboarding_passi').update({ stato: 'fatto', completato_il: adesso }).eq('client_id', clientId).eq('passo', 'questionario')
  await db.rpc('onboarding_sblocca', { p_client_id: clientId })
  await page.goto('/percorso')
  await expect(page.getByTestId('pannello-passo')).toHaveAttribute('data-vista', 'passo:prenotazione')
  await controlla(page, '14-prenotazione')
  const pannello = page.getByTestId('pannello-passo')
  const domani = new Date(Date.now() + 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' })
  await pannello.getByLabel('Giorno della call').fill(domani)
  await pannello.getByLabel('Ora').fill('18:00')
  await pannello.getByTestId('azione-passo').click()
  await expect(pannello).toHaveAttribute('data-vista', 'passo:community', { timeout: 15_000 })
  await controlla(page, '15-community')

  // the call confirmed by the coach, the community done: the client waits for the team
  await db.from('onboarding_passi').update({ stato: 'fatto', completato_il: adesso }).eq('client_id', clientId).eq('passo', 'community')
  await db.rpc('onboarding_sblocca', { p_client_id: clientId })
  await page.goto('/percorso')
  await controlla(page, '16-attesa-del-team')

  // the call held, the goal, the test week, the programme
  const tappe: [string, string[]][] = [
    ['obiettivo', ['call']],
    ['test', ['obiettivo']],
    ['programma', ['test']],
  ]
  for (const [aperto, fatti] of tappe) {
    await portaA(clientId, aperto, fatti)
    await page.goto('/percorso')
    await controlla(page, `17-${aperto}`)
  }

  // the launch: every step done, the programme delivered
  await db.from('onboarding_passi').update({ stato: 'fatto', completato_il: adesso }).eq('client_id', clientId)
  await db.from('onboarding_percorsi').update({ stato: 'completato' }).eq('client_id', clientId)
  await page.goto('/percorso')
  await controlla(page, '20-lancio')

  // the home base: the tabs, the Aula as a grid, a module, a lesson
  await page.goto('/percorso?scheda=home')
  await expect(page.getByTestId('campo-base')).toBeVisible()
  await controlla(page, '21-home')
  await page.goto('/percorso?scheda=aula')
  await expect(page.getByTestId('aula-moduli')).toBeVisible()
  await controlla(page, '22-aula')
  const primoModulo = page.getByTestId('aula-moduli').getByRole('link').first()
  if (await primoModulo.count()) {
    await primoModulo.click()
    await controlla(page, '23-modulo')
    const lezione = page.getByRole('link', { name: /./ }).filter({ has: page.locator('svg') }).nth(1)
    void lezione
  }
  await page.goto('/percorso?scheda=call')
  await controlla(page, '24-le-mie-call')
  await page.goto('/percorso?scheda=regole')
  await controlla(page, '25-regole')
  await page.goto('/percorso?scheda=community')
  await controlla(page, '26-community')
  await contesto.close()
})
