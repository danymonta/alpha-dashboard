import { readdirSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

const leggi = (percorso: string) => readFileSync(new URL(`../${percorso}`, import.meta.url), 'utf8')

describe('supabase/config.toml', () => {
  // The Insight's pg_net, pg_cron and Vault objects stay out of reach because
  // their schemas are never exposed by the Data API (CLAUDE.md section 29): the
  // cloud project's «Exposed schemas» must say the same.
  it('la Data API espone solo public e graphql_public', () => {
    const config = leggi('supabase/config.toml')
    const api = config.slice(config.indexOf('[api]'), config.indexOf('\n[', config.indexOf('[api]') + 1))
    const righe = api.split('\n').filter((riga) => /^\s*schemas\s*=/.test(riga))
    expect(righe).toHaveLength(1)
    expect(JSON.parse(righe[0].split('=')[1].trim())).toEqual(['public', 'graphql_public'])
  })

  it('il seed dell’Insight si carica con gli altri, dopo i post del seed', () => {
    const config = leggi('supabase/config.toml')
    expect(config).toMatch(/sql_paths\s*=\s*\[[^\]]*"\.\/seeds\/\*\.sql"/)
    const seeds = readdirSync(new URL('../supabase/seeds/', import.meta.url)).filter((f) => f.endsWith('.sql')).sort()
    expect(seeds.indexOf('40_insight.sql')).toBeGreaterThan(seeds.indexOf('27_post_instagram.sql'))
    expect(seeds.indexOf('27_post_instagram.sql')).toBeGreaterThanOrEqual(0)
  })
})
