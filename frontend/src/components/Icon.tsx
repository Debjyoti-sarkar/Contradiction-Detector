import {
  ArrowDownWideNarrow,
  Activity,
  ArrowUpRight,
  Check,
  CircleAlert,
  CircleCheck,
  ChevronRight,
  Clock3,
  Copy,
  Download,
  FileText,
  Gavel,
  Info,
  KeyRound,
  ListFilter,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  X,
  Sun,
  Moon,
  FileUp,
  Scale,
  TriangleAlert,
  Loader2,
  Keyboard,
  type LucideIcon,
} from 'lucide-react'
import type { ComponentProps } from 'react'

export type IconName =
  | 'activity'
  | 'arrow'
  | 'sort'
  | 'check'
  | 'chevron'
  | 'circle-alert'
  | 'circle-check'
  | 'clock'
  | 'close'
  | 'copy'
  | 'download'
  | 'file'
  | 'filter'
  | 'gavel'
  | 'info'
  | 'key-round'
  | 'rotate'
  | 'search'
  | 'shield'
  | 'spark'
  | 'upload'
  | 'users'
  | 'sun'
  | 'moon'
  | 'file-up'
  | 'scale'
  | 'warning'
  | 'loader'
  | 'keyboard'

const icons: Record<IconName, LucideIcon> = {
  activity: Activity,
  arrow: ArrowUpRight,
  sort: ArrowDownWideNarrow,
  check: Check,
  'circle-alert': CircleAlert,
  'circle-check': CircleCheck,
  chevron: ChevronRight,
  clock: Clock3,
  close: X,
  copy: Copy,
  download: Download,
  file: FileText,
  filter: ListFilter,
  gavel: Gavel,
  info: Info,
  'key-round': KeyRound,
  rotate: RotateCcw,
  search: Search,
  shield: ShieldCheck,
  spark: Sparkles,
  upload: Upload,
  users: Users,
  sun: Sun,
  moon: Moon,
  'file-up': FileUp,
  scale: Scale,
  warning: TriangleAlert,
  loader: Loader2,
  keyboard: Keyboard,
}

interface IconProps extends Omit<ComponentProps<LucideIcon>, 'ref'> {
  name: IconName
}

export function Icon({ name, ...props }: IconProps) {
  const Component = icons[name]
  return <Component aria-hidden="true" focusable="false" strokeWidth={1.7} {...props} />
}
