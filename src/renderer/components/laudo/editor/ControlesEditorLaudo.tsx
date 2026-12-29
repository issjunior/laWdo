import { obterIdentificacaoBkpLaudo } from '@shared/utils/nomes-documentos-rep';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  Braces,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Clock3,
  Database,
  Download,
  Eye,
  File,
  FileDown,
  FileText,
  Layers3,
  Loader2,
  PanelBottom,
  PanelTop,
  Save,
  RefreshCw,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { ParteApresentacaoLaudo } from '@shared/configuracoes/apresentacao-laudo';
import type { EstadoSalvamentoLaudo } from '@/hooks/useGerenciadorAlteracoesLaudo';
import { cn } from '@/lib/utils';
export { obterClasseBadgeStatusLocal as obterClasseBadgeStatusLaudo } from '@/lib/status-visual';

type FormatoExportacaoLaudo = 'pdf' | 'docx' | 'odt' | 'bkp';
type ModoConteudoLaudo = 'dados' | 'chaves';
type ModoOrganizacaoLaudo = 'single' | 'multi';

interface OpcaoSegmentada<T extends string> {
  valor: T;
  rotulo: string;
  icone: LucideIcon;
}

interface ControleSegmentadoProps<T extends string> {
  rotulo: string;
  valor: T;
  opcoes: Array<OpcaoSegmentada<T>>;
  onChange: (valor: T) => void;
  bloqueado?: boolean;
}

function ControleSegmentado<T extends string>({
  rotulo,
  valor,
  opcoes,
  onChange,
  bloqueado = false,
}: ControleSegmentadoProps<T>) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{rotulo}</span>
      <div
        role="group"
        aria-label={rotulo}
        className="flex min-w-0 items-center gap-1 rounded-lg border bg-muted/50 p-1"
      >
        {opcoes.map(opcao => {
          const Icone = opcao.icone;
          const selecionada = valor === opcao.valor;
          return (
            <Button
              key={opcao.valor}
              type="button"
              variant={selecionada ? 'default' : 'ghost'}
              size="sm"
              aria-pressed={selecionada}
              disabled={bloqueado}
              onClick={() => onChange(opcao.valor)}
              className="h-8 min-w-0 gap-1.5 px-2.5 text-xs"
            >
              <Icone className="size-3.5" />
              <span className="truncate">{opcao.rotulo}</span>
            </Button>
          );
        })}
      </div>
    </div>
  );
}

const configuracaoEstadoSalvamento: Record<
  EstadoSalvamentoLaudo,
  { rotulo: string; icone: LucideIcon; classe: string }
> = {
  salvo: {
    rotulo: 'Salvo',
    icone: CheckCircle2,
    classe: 'text-muted-foreground',
  },
  pendente: {
    rotulo: 'Alterações não salvas',
    icone: Clock3,
    classe: 'text-amber-700 dark:text-amber-400',
  },
  salvando: {
    rotulo: 'Salvando...',
    icone: Loader2,
    classe: 'text-muted-foreground',
  },
  erro: {
    rotulo: 'Falha ao salvar',
    icone: CircleAlert,
    classe: 'text-destructive',
  },
};

function IndicadorSalvamento({ estado }: { estado: EstadoSalvamentoLaudo }) {
  const configuracao = configuracaoEstadoSalvamento[estado];
  const Icone = configuracao.icone;
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn('inline-flex items-center gap-1.5 text-xs font-medium', configuracao.classe)}
    >
      <Icone className={cn('size-3.5', estado === 'salvando' && 'animate-spin')} />
      {configuracao.rotulo}
    </span>
  );
}

interface CabecalhoEditorLaudoProps {
  repNumero: string;
  nomeEnvolvido?: string;
  estadoSalvamento: EstadoSalvamentoLaudo;
  operacaoEmAndamento: boolean;
  carregandoPreview: boolean;
  exportando: boolean;
  libreOfficeDisponivel: boolean | null;
  onVoltar: () => void;
  onIrAoFinal: () => void;
  onVisualizar: () => void;
  onExportar: (formato: FormatoExportacaoLaudo) => void;
  onSalvar: () => void;
  onAtualizarRep?: () => void;
}

export function CabecalhoEditorLaudo({
  repNumero,
  estadoSalvamento,
  operacaoEmAndamento,
  carregandoPreview,
  exportando,
  libreOfficeDisponivel,
  onVoltar,
  onIrAoFinal,
  onVisualizar,
  onExportar,
  onSalvar,
  onAtualizarRep = () => undefined,
}: CabecalhoEditorLaudoProps) {
  return (
    <header className="-mx-4 -mt-6 overflow-hidden border-b bg-background px-4 py-2 md:-mx-8 md:px-8">
      <div className="flex min-w-0 items-center gap-4">
        <div className="flex min-w-0 shrink-0 items-center gap-2.5">
          <h1 className="shrink-0 whitespace-nowrap text-lg font-bold leading-tight tracking-tight text-primary">
            REP {repNumero}
          </h1>
        </div>

        <div className="flex min-w-0 flex-1 items-center justify-end gap-1 [&>button]:gap-1 [&>button]:px-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onVoltar}
            className="gap-2"
          >
            <ArrowLeft className="size-4" />
            Voltar
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onIrAoFinal}
            className="gap-2"
          >
            <ArrowDown className="size-4" />
            Ir ao final
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onVisualizar}
            disabled={operacaoEmAndamento}
            className="gap-2"
          >
            {carregandoPreview ? <Loader2 className="size-4 animate-spin" /> : <Eye className="size-4" />}
            {carregandoPreview ? 'Gerando...' : 'Visualizar'}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={operacaoEmAndamento}
                className="gap-2"
              >
                {exportando ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
                {exportando ? 'Exportando...' : 'Exportar'}
                <ChevronDown className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
              <DropdownMenuItem onClick={() => onExportar('pdf')}>
                <FileDown className="mr-2 size-4" />
                Baixar PDF
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onExportar('docx')}>
                <FileText className="mr-2 size-4" />
                Baixar Word (.docx)
                <Badge
                  variant="outline"
                  title="Em desenvolvimento"
                  className="ml-auto shrink-0 border-amber-300 bg-amber-100 px-1.5 py-0 text-[10px] text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                >
                  Beta
                </Badge>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => onExportar('odt')}
                disabled={libreOfficeDisponivel !== true}
              >
                <File className="mr-2 size-4" />
                Baixar ODT (.odt)
                <Badge
                  variant="outline"
                  title={`Em desenvolvimento${libreOfficeDisponivel !== true ? ` · ${libreOfficeDisponivel === null ? 'Verificando LibreOffice' : 'Requer LibreOffice'}` : ''}`}
                  className="ml-auto shrink-0 border-amber-300 bg-amber-100 px-1.5 py-0 text-[10px] text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                >
                  Beta
                </Badge>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onExportar('bkp')}>
                <Database className="mr-2 size-4" />
                BKP do laudo {obterIdentificacaoBkpLaudo(repNumero).numeroFormatado}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onAtualizarRep}
            disabled={operacaoEmAndamento}
            className="gap-2"
          >
            <RefreshCw className="size-4" />
            Atualizar REP
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={onSalvar}
            disabled={operacaoEmAndamento}
            className="gap-2"
          >
            {estadoSalvamento === 'salvando'
              ? <Loader2 className="size-4 animate-spin" />
              : <Save className="size-4" />}
            {estadoSalvamento === 'salvando' ? 'Salvando...' : 'Salvar'}
          </Button>
        </div>
      </div>
    </header>
  );
}

const PARTES_APRESENTACAO: Array<{ parte: ParteApresentacaoLaudo; rotulo: string; dica: string; icone: LucideIcon }> = [
  { parte: 'cabecalho', rotulo: 'Cabeçalho', dica: 'Editar o cabeçalho somente deste laudo', icone: PanelTop },
  { parte: 'fechamento', rotulo: 'Fechamento', dica: 'Editar o fechamento somente deste laudo', icone: PanelBottom },
];

interface BarraEditorLaudoProps {
  bloqueado?: boolean;
  modoConteudo: ModoConteudoLaudo;
  modoOrganizacao: ModoOrganizacaoLaudo;
  onModoConteudoChange: (modo: ModoConteudoLaudo) => void;
  onModoOrganizacaoChange: (modo: ModoOrganizacaoLaudo) => void;
  onAbrirIndicePlaceholders?: () => void;
  /** Ausente quando o cabeçalho e o fechamento do laudo não podem ser alterados. */
  onEditarApresentacao?: (parte: ParteApresentacaoLaudo) => void;
}

export function BarraEditorLaudo({
  bloqueado = false,
  modoConteudo,
  modoOrganizacao,
  onModoConteudoChange,
  onModoOrganizacaoChange,
  onAbrirIndicePlaceholders = () => undefined,
  onEditarApresentacao,
}: BarraEditorLaudoProps) {
  return (
    <div className="flex min-w-0 flex-wrap items-end gap-3 border-t pt-4">
      <div className="flex min-w-0 flex-col gap-1.5">
        <span className="text-xs font-medium text-muted-foreground">Conteúdo exibido</span>
        <div role="group" aria-label="Conteúdo exibido" className="flex min-w-0 items-center gap-1 rounded-lg border bg-muted/50 p-1">
          <Button
            type="button"
            variant={modoConteudo === 'dados' ? 'default' : 'ghost'}
            size="sm"
            aria-pressed={modoConteudo === 'dados'}
            disabled={bloqueado}
            onClick={() => onModoConteudoChange('dados')}
            className="h-8 min-w-0 gap-1.5 px-2.5 text-xs"
          >
            <Database className="size-3.5" />
            <span className="truncate">Dados da REP</span>
          </Button>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant={modoConteudo === 'chaves' ? 'default' : 'ghost'}
                size="sm"
                aria-pressed={modoConteudo === 'chaves'}
                aria-label="Opções de placeholders"
                disabled={bloqueado}
                className="h-8 min-w-0 gap-1.5 px-2.5 text-xs"
              >
                <Braces className="size-3.5" />
                <span className="truncate">Placeholders</span>
                <ChevronDown className="size-3" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-52">
              <DropdownMenuItem onSelect={() => onModoConteudoChange('chaves')}>
                <Braces className="size-4" />
                Exibir chaves no documento
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={onAbrirIndicePlaceholders}>
                <Database className="size-4" />
                Ver índice de placeholders
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <ControleSegmentado
        bloqueado={bloqueado}
        rotulo="Organização"
        valor={modoOrganizacao}
        onChange={onModoOrganizacaoChange}
        opcoes={[
          { valor: 'single', rotulo: 'Documento único', icone: FileText },
          { valor: 'multi', rotulo: 'Por seções', icone: Layers3 },
        ]}
      />
      {onEditarApresentacao && (
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Somente neste laudo</span>
          <div role="group" aria-label="Somente neste laudo" className="flex min-w-0 items-center gap-1 rounded-lg border bg-muted/50 p-1">
            {PARTES_APRESENTACAO.map(({ parte, rotulo, dica, icone: Icone }) => (
              <Button
                key={parte}
                type="button"
                variant="ghost"
                size="sm"
                title={dica}
                disabled={bloqueado}
                onClick={() => onEditarApresentacao(parte)}
                className="h-8 min-w-0 gap-1.5 px-2.5 text-xs"
              >
                <Icone className="size-3.5" />
                <span className="truncate">{rotulo}</span>
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface RodapeEditorLaudoProps {
  estadoSalvamento: EstadoSalvamentoLaudo;
  operacaoEmAndamento: boolean;
  onVoltar: () => void;
  onVoltarAoTopo: () => void;
  onSalvar: () => void;
}

export function RodapeEditorLaudo({
  estadoSalvamento,
  operacaoEmAndamento,
  onVoltar,
  onVoltarAoTopo,
  onSalvar,
}: RodapeEditorLaudoProps) {
  return (
    <footer
      id="rodape-editor-laudo"
      className="mt-6 grid gap-3 border-t pt-4 sm:grid-cols-[1fr_auto] sm:items-center"
    >
      <div className="flex flex-wrap items-center gap-4">
        <Button type="button" variant="secondary" size="sm" onClick={onVoltar} className="gap-2">
          <ArrowLeft className="size-4" />
          Voltar para laudos
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onVoltarAoTopo}
          className="gap-2"
        >
          <ArrowUp className="size-4" />
          Voltar ao topo
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
        <IndicadorSalvamento estado={estadoSalvamento} />
        <Button
          type="button"
          onClick={onSalvar}
          disabled={operacaoEmAndamento}
          className="gap-2"
        >
          {estadoSalvamento === 'salvando'
            ? <Loader2 className="size-4 animate-spin" />
            : <Save className="size-4" />}
          {estadoSalvamento === 'salvando' ? 'Salvando...' : 'Salvar laudo'}
        </Button>
      </div>
    </footer>
  );
}
