import {
  Bell,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  Clapperboard,
  FileText,
  FolderKanban,
  Images,
  Inbox,
  KeyRound,
  ListChecks,
  ListTodo,
  Megaphone,
  MessagesSquare,
  Package,
  Percent,
  Phone,
  PhoneOff,
  PiggyBank,
  PlayCircle,
  Receipt,
  Rocket,
  SquareKanban,
  Target,
  Timer,
  Trophy,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'

import type { NomeOggetto } from '@/components/tre-d/nomi'
import { FotoOggetto } from '@/components/tre-d/oggetto-3d'

type Props = {
  titolo: string
  descrizione: string
  Icona?: LucideIcon
  azione?: ReactNode
}

/**
 * The 3D object of an empty state (1.102.0), from the icon of its page. A state that says something
 * is not there (a search with no result, a page that is gone) keeps its flat icon.
 */
const OGGETTO = new Map<LucideIcon, NomeOggetto>([
  [Bell, 'campana'],
  [CalendarClock, 'calendario'],
  [CalendarDays, 'calendario'],
  [CalendarPlus, 'calendario'],
  [Clapperboard, 'video'],
  [FileText, 'appunti'],
  [FolderKanban, 'cartella'],
  [Images, 'fotocamera'],
  [KeyRound, 'chiave'],
  [ListChecks, 'appunti'],
  [ListTodo, 'appunti'],
  [Megaphone, 'stella'],
  [MessagesSquare, 'chat'],
  [Package, 'carrello'],
  [Percent, 'monete'],
  [Phone, 'telefono'],
  [PhoneOff, 'telefono'],
  [PiggyBank, 'monete'],
  [PlayCircle, 'video'],
  [Receipt, 'monete'],
  [Rocket, 'razzo'],
  [SquareKanban, 'appunti'],
  [Target, 'stella'],
  [Timer, 'cronometro'],
  [Trophy, 'coppa'],
  [Users, 'persone'],
  [Wallet, 'monete'],
])

/** Empty state: never a blank screen, always a next step. */
export function StatoVuoto({ titolo, descrizione, Icona = Inbox, azione }: Props) {
  const oggetto = OGGETTO.get(Icona)
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-10 text-center">
      {oggetto ? (
        <FotoOggetto nome={oggetto} subito className="-mt-2 -mb-1 size-28" />
      ) : (
        <Icona className="size-6 text-muted-foreground" aria-hidden="true" />
      )}
      <div className="space-y-1">
        <p className="text-sm font-medium">{titolo}</p>
        <p className="mx-auto max-w-sm text-sm text-muted-foreground">
          {descrizione}
        </p>
      </div>
      {azione}
    </div>
  )
}
