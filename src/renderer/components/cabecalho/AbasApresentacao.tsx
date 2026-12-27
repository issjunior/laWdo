import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import type { CabecalhoLaudo, ParteApresentacaoLaudo } from '@shared/configuracoes/apresentacao-laudo';
import { CamposCabecalho } from './CamposCabecalho';
import { CamposFechamento } from './CamposFechamento';
import type { ContextoEditor, OrigemAlteracao } from './EditorApresentacao';
import type { RascunhoFechamento } from './rascunho-fechamento';

interface AbasApresentacaoProps extends ContextoEditor {
  aba: ParteApresentacaoLaudo;
  aoTrocarAba: (aba: ParteApresentacaoLaudo) => void;
  salvando: boolean;
  cabecalho: CabecalhoLaudo;
  aoAlterarCabecalho: (alterar: (atual: CabecalhoLaudo) => CabecalhoLaudo, origem?: OrigemAlteracao) => void;
  fechamento: RascunhoFechamento;
  aoAlterarFechamento: (alterar: (atual: RascunhoFechamento) => RascunhoFechamento, origem?: OrigemAlteracao) => void;
  rotuloInserirFechamento: string;
  avisoFechamentoDesativado: string;
  descricaoFechamento: string;
  prefixo?: string;
  /** Mantém as abas visíveis e rola só o conteúdo; o elemento pai precisa ser flex em coluna com altura definida. */
  abasFixas?: boolean;
}

/** Abas de cabeçalho e fechamento, usadas na configuração geral e na edição de um laudo. */
export function AbasApresentacao({
  aba, aoTrocarAba, salvando, cabecalho, aoAlterarCabecalho, fechamento, aoAlterarFechamento,
  rotuloInserirFechamento, avisoFechamentoDesativado, descricaoFechamento, prefixo, abasFixas = false, ...contexto
}: AbasApresentacaoProps) {
  const classeConteudo = cn('space-y-6 data-[state=inactive]:hidden', abasFixas && 'min-h-0 flex-1 overflow-y-auto pr-1');
  return (
    <Tabs value={aba} onValueChange={valor => aoTrocarAba(valor === 'fechamento' ? 'fechamento' : 'cabecalho')}
      className={cn(abasFixas && 'flex min-h-0 flex-1 flex-col')}>
      <TabsList className={cn(abasFixas && 'shrink-0 self-start')}>
        <TabsTrigger value="cabecalho">Cabeçalho</TabsTrigger>
        <TabsTrigger value="fechamento">Fechamento</TabsTrigger>
      </TabsList>
      {/* As duas abas ficam montadas para que trocar de aba não descarte a edição. */}
      <TabsContent value="cabecalho" forceMount className={classeConteudo}>
        <CamposCabecalho {...contexto} prefixo={prefixo} cabecalho={cabecalho} salvando={salvando} aoAlterar={aoAlterarCabecalho} />
      </TabsContent>
      <TabsContent value="fechamento" forceMount className={classeConteudo}>
        <CamposFechamento {...contexto} prefixo={prefixo} fechamento={fechamento} salvando={salvando} aoAlterar={aoAlterarFechamento}
          rotuloInserir={rotuloInserirFechamento} avisoDesativado={avisoFechamentoDesativado} descricao={descricaoFechamento} />
      </TabsContent>
    </Tabs>
  );
}
