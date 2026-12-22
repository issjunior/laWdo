import type { LucideIcon } from 'lucide-react'
import {
  Brain,
  Database,
  FileText,
  Image,
  FlaskConical,
  Globe,
  LayoutDashboard,
  Layers,
  Network,
  Package,
  PencilRuler,
  Puzzle,
  Ruler,
  ScrollText,
  Settings,
  Target,
  Users,
  Wand2,
  Wrench,
} from 'lucide-react'

type ItemMenuBase = {
  title: string
  icon: LucideIcon
  abertoPorPadrao?: boolean
  beta?: boolean
}

type ItemMenuFolha = ItemMenuBase & {
  path: string
}

type ItemMenuGrupo = ItemMenuBase & {
  items: ItemMenuFolha[]
}

export type ItemMenu = ItemMenuFolha | ItemMenuGrupo

export const itensMenu: ItemMenu[] = [
  {
    title: 'Dashboard',
    icon: LayoutDashboard,
    path: '/',
  },
  {
    title: 'Cadastros',
    icon: Puzzle,
    items: [
      { title: 'Solicitantes', path: '/solicitantes', icon: Users },
      { title: 'Tipos de Exame', path: '/tipos-exame', icon: FlaskConical },
      { title: 'Cabeçalho', path: '/cabecalho', icon: FileText },
      { title: 'Placeholders', path: '/placeholders', icon: Puzzle },
      { title: 'Templates', path: '/templates', icon: FileText },
    ],
  },
  {
    title: 'Requisições (REPs)',
    icon: ScrollText,
    items: [
      { title: 'REPs', path: '/reps', icon: ScrollText },
    ],
  },
  {
    title: 'Laudos',
    icon: FileText,
    items: [
      { title: 'Editor de Laudos', path: '/laudos', icon: FileText },
    ],
  },
  {
    title: 'Ferramentas',
    icon: Wrench,
    abertoPorPadrao: false,
    items: [
      { title: 'Projéteis', path: '/projeteis', icon: Target, beta: true },
      { title: 'Croqui', path: '/croqui', icon: PencilRuler, beta: true },
    ],
  },
  {
    title: 'Wizard',
    icon: Wand2,
    abertoPorPadrao: false,
    beta: true,
    items: [
      { title: 'Categorias', path: '/categorias-pecas', icon: Layers },
      { title: 'Peças', path: '/pecas', icon: Package },
      { title: 'Wizards', path: '/wizards', icon: Wand2 },
    ],
  },
  {
    title: 'Configurações',
    icon: Settings,
    items: [
      { title: 'Modelos IA', path: '/modelos-ia', icon: Brain },
      { title: 'Imagens', path: '/imagens', icon: Image },
      { title: 'Margens do PDF', path: '/margens', icon: Ruler },
      { title: 'API GDL', path: '/gdl-config', icon: Network },
      { title: 'Proxy da rede', path: '/proxy-rede', icon: Globe },
      { title: 'Backup', path: '/backup', icon: Database },
      { title: 'Logs', path: '/logs', icon: FileText },
    ],
  },
]
