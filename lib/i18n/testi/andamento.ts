import { bilingue } from '@/lib/i18n/lingua'

/**
 * The trend of the business (27/12/2026, Dany: «non vedo una media di fatturato mensile… così
 * calcoliamo un churn rate»): the block of the Panoramica and of the sales recap.
 */
export const ANDAMENTO = bilingue(
  {
    titolo: 'Media mensile e clienti',
    media: {
      etichetta: 'Media al mese',
      spiegazione:
        'La media di quanto è entrato ogni mese negli ultimi 12 mesi finiti, al netto dei rimborsi. Il mese in corso non conta. Il confronto è con i 12 mesi prima.',
    },
    mediaSuMesi: (n: number) => `sugli ultimi ${n} mesi finiti`,
    confronto: 'vs 12 mesi prima',
    anno: (anno: number, media: string) => `${anno}: ${media} al mese`,
    attivi: {
      etichetta: 'Clienti attivi',
      spiegazione: 'I clienti con un percorso in corso (nuovo o rinnovo). Un upsell da solo non conta.',
    },
    movimento: (nuovi: number, usciti: number, mese: string) =>
      `${mese}: ${nuovi} ${nuovi === 1 ? 'entrato' : 'entrati'}, ${usciti} ${usciti === 1 ? 'uscito' : 'usciti'}`,
    churn: {
      etichetta: 'Churn al mese',
      spiegazione:
        'Quanti clienti attivi il primo del mese hanno finito il percorso in quel mese e non hanno ripreso entro 30 giorni. La media conta gli ultimi 12 mesi già definitivi.',
    },
    churnMese: (mese: string, valore: string) => `${mese}: ${valore} finora`,
    valore: {
      etichetta: 'Valore cliente',
      spiegazione: 'Quanto ha pagato in media ogni cliente da quando è entrato, percorsi e rinnovi insieme.',
    },
    valoreNota: 'in media, da quando è entrato',
    meseMese: 'Mese per mese',
    caption: 'Incassato, clienti entrati e usciti e churn, mese per mese',
    col: { mese: 'Mese', cash: 'Incassato', nuovi: 'Entrati', attivi: 'Attivi il 1°', usciti: 'Usciti', churn: 'Churn' },
    provvisorio: '* Mese non ancora definitivo: chi ha finito da meno di 30 giorni può ancora rinnovare.',
  },
  {
    titolo: 'Monthly average and clients',
    media: {
      etichetta: 'Monthly average',
      spiegazione:
        'The average of what came in every month over the last 12 finished months, net of refunds. The month in progress does not count. The comparison is with the 12 months before.',
    },
    mediaSuMesi: (n: number) => `over the last ${n} finished months`,
    confronto: 'vs 12 months before',
    anno: (anno: number, media: string) => `${anno}: ${media} a month`,
    attivi: {
      etichetta: 'Active clients',
      spiegazione: 'The clients with a programme in progress (new or renewal). An upsell alone does not count.',
    },
    movimento: (nuovi: number, usciti: number, mese: string) => `${mese}: ${nuovi} joined, ${usciti} left`,
    churn: {
      etichetta: 'Monthly churn',
      spiegazione:
        'How many clients active on the first of the month finished their programme in that month and did not start again within 30 days. The average counts the last 12 months that are final.',
    },
    churnMese: (mese: string, valore: string) => `${mese}: ${valore} so far`,
    valore: {
      etichetta: 'Client value',
      spiegazione: 'How much each client has paid on average since joining, programmes and renewals together.',
    },
    valoreNota: 'on average, since joining',
    meseMese: 'Month by month',
    caption: 'Cash collected, clients joined and left, and churn, month by month',
    col: { mese: 'Month', cash: 'Collected', nuovi: 'Joined', attivi: 'Active on the 1st', usciti: 'Left', churn: 'Churn' },
    provvisorio: '* Not final yet: whoever finished less than 30 days ago can still renew.',
  },
)
