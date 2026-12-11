'use client'

import { CircleCheck, FileSearch, LoaderCircle, TriangleAlert, UserPlus } from 'lucide-react'
import { useState, useTransition } from 'react'
import { toast } from 'sonner'

import { controllaFoglioEsistenti, importaEsistenti } from '@/app/(app)/settings/onboarding/esistenti-actions'
import { useLingua } from '@/components/i18n/lingua-provider'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ONBOARDING } from '@/lib/i18n/testi/onboarding'
import type { Controllo, Importazione } from '@/lib/percorso/clienti-esistenti'

type ControlloOk = Extract<Controllo, { ok: true }>
type ImportazioneOk = Extract<Importazione, { ok: true }>

/**
 * «Clienti già in percorso» (Impostazioni › Onboarding, 1.92.0): once, the active clients of the old Google
 * form get their client area. «Controlla il foglio» says who matches and what happens to each, without
 * writing; «Importa» asks first and then does it. Only names, counts and reasons reach this card.
 */
export function ClientiEsistenti() {
  const lingua = useLingua()
  const t = ONBOARDING[lingua].impostazioni.esistenti
  const [controllo, setControllo] = useState<ControlloOk | null>(null)
  const [resoconto, setResoconto] = useState<ImportazioneOk | null>(null)
  const [errore, setErrore] = useState<string | null>(null)
  const [domanda, setDomanda] = useState(false)
  const [leggo, avviaLettura] = useTransition()
  const [importo, avviaImporto] = useTransition()

  const daFare = controllo?.abbinati.filter((a) => a.stato === 'pronto' || a.stato === 'da_completare').length ?? 0

  function controlla() {
    setErrore(null)
    setResoconto(null)
    avviaLettura(async () => {
      try {
        const esito = await controllaFoglioEsistenti()
        if (!esito.ok) {
          setErrore(esito.errore)
          return
        }
        setControllo(esito)
      } catch {
        setErrore(t.errore)
      }
    })
  }

  function importa() {
    setErrore(null)
    avviaImporto(async () => {
      try {
        const esito = await importaEsistenti()
        setDomanda(false)
        if (!esito.ok) {
          setErrore(esito.errore)
          return
        }
        setResoconto(esito)
        setControllo(null)
        toast.success(t.importati(esito.importati.length))
      } catch {
        setDomanda(false)
        setErrore(t.errore)
      }
    })
  }

  return (
    <section aria-labelledby="clienti-esistenti-titolo" className="space-y-3 rounded-xl bg-card p-3" data-testid="clienti-esistenti">
      <h2 id="clienti-esistenti-titolo" className="text-sm font-medium">
        {t.titolo}
      </h2>
      <p className="text-sm text-muted-foreground">{t.descrizione}</p>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="h-11 gap-2" disabled={leggo || importo} onClick={controlla} data-testid="esistenti-controlla">
          {leggo ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <FileSearch className="size-4" aria-hidden="true" />}
          {leggo ? t.controllando : t.controlla}
        </Button>
        {controllo && daFare > 0 ? (
          <Button type="button" className="h-11 gap-2" disabled={leggo || importo} onClick={() => setDomanda(true)} data-testid="esistenti-importa">
            <UserPlus className="size-4" aria-hidden="true" />
            {t.importa} ({daFare})
          </Button>
        ) : null}
      </div>

      {errore ? (
        <p role="alert" className="flex items-start gap-2 text-sm text-status-critical">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {errore}
        </p>
      ) : null}

      {controllo ? (
        <div className="space-y-3 text-sm" aria-live="polite" data-testid="esistenti-controllo">
          {controllo.abbinati.length === 0 ? (
            <p className="text-muted-foreground">{t.nessunAbbinato}</p>
          ) : (
            <div className="space-y-1.5">
              <p className="font-medium">{t.abbinati(controllo.abbinati.length)}</p>
              <ul className="divide-y divide-border rounded-lg border border-border">
                {controllo.abbinati.map((a) => (
                  <li key={a.clientId} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-3 py-2">
                    <span className="min-w-0">
                      <span className="block wrap-anywhere">{a.nome}</span>
                      {a.motivo ? <span className="block text-xs text-muted-foreground">{t.motivi[a.motivo]}</span> : null}
                      {!a.motivo && a.emailDalFoglio ? <span className="block text-xs text-muted-foreground">{t.emailDalFoglio}</span> : null}
                      {!a.motivo && a.emailDiversa ? <span className="block text-xs text-status-warning">{t.emailDiversa}</span> : null}
                    </span>
                    <span
                      className={`text-xs ${a.stato === 'saltato' ? 'text-status-warning' : a.stato === 'importato' ? 'text-status-ok' : 'text-foreground'}`}
                      data-stato={a.stato}
                    >
                      {t.stati[a.stato]}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {controllo.senzaRiga.length > 0 ? (
            <div className="space-y-1">
              <p className="font-medium">{t.senzaRiga(controllo.senzaRiga.length)}</p>
              <p className="text-muted-foreground wrap-anywhere">{controllo.senzaRiga.join(', ')}</p>
            </div>
          ) : null}
          {controllo.nonAbbinate > 0 ? <p className="text-muted-foreground">{t.nonAbbinate(controllo.nonAbbinate)}</p> : null}
          {controllo.superate > 0 ? <p className="text-muted-foreground">{t.superate(controllo.superate)}</p> : null}
          {controllo.giaDellApp > 0 ? <p className="text-muted-foreground">{t.giaDellApp(controllo.giaDellApp)}</p> : null}
        </div>
      ) : null}

      {resoconto ? (
        <div className="space-y-2 text-sm" role="status" data-testid="esistenti-resoconto">
          <p className="flex items-start gap-2 font-medium text-status-ok">
            <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {[
              t.importati(resoconto.importati.length),
              ...(resoconto.giaImportati.length > 0 ? [t.giaImportati(resoconto.giaImportati.length)] : []),
              ...(resoconto.saltati.length > 0 ? [t.saltati(resoconto.saltati.length)] : []),
            ].join(' · ')}
          </p>
          {resoconto.importati.length > 0 ? <p className="text-muted-foreground wrap-anywhere">{resoconto.importati.join(', ')}</p> : null}
          {resoconto.saltati.length > 0 ? (
            <ul className="list-disc space-y-0.5 pl-5 text-status-warning">
              {resoconto.saltati.map((s) => (
                <li key={s.nome} className="wrap-anywhere">
                  {s.nome}: {t.motivi[s.motivo]}
                </li>
              ))}
            </ul>
          ) : null}
          {resoconto.emailDiverse.length > 0 ? (
            <p className="text-muted-foreground wrap-anywhere">
              {t.emailDiverse} {resoconto.emailDiverse.join(', ')}
            </p>
          ) : null}
          {resoconto.importati.length > 0 ? <p className="text-muted-foreground">{t.dopo}</p> : null}
        </div>
      ) : null}

      <Dialog open={domanda} onOpenChange={(v) => !importo && setDomanda(v)}>
        <DialogContent showCloseButton={false} data-testid="esistenti-domanda">
          <DialogHeader>
            <DialogTitle>{t.titolo}</DialogTitle>
            <DialogDescription>{t.conferma(daFare)}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" className="h-11" disabled={importo} onClick={() => setDomanda(false)}>
              {ONBOARDING[lingua].annulla}
            </Button>
            <Button type="button" className="h-11" disabled={importo} onClick={importa} data-testid="esistenti-si">
              {importo ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
              {importo ? t.importando : t.confermaSi}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
