import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import type { CabecalhoLaudo } from '@shared/configuracoes/apresentacao-laudo';
import { EditorApresentacao, type ContextoEditor, type OrigemAlteracao } from './EditorApresentacao';

interface CamposCabecalhoProps extends ContextoEditor {
  cabecalho: CabecalhoLaudo;
  salvando: boolean;
  aoAlterar: (alterar: (atual: CabecalhoLaudo) => CabecalhoLaudo, origem?: OrigemAlteracao) => void;
  /** Diferencia os identificadores quando os campos aparecem fora da página de configuração. */
  prefixo?: string;
}

export function CamposCabecalho({ cabecalho, salvando, aoAlterar, prefixo = '', ...contexto }: CamposCabecalhoProps) {
  const bloqueado = !contexto.carregado || salvando;
  const idPrimeira = `${prefixo}inserir-cabecalho-primeira-pagina`;
  const idTodas = `${prefixo}inserir-cabecalho-todas-paginas`;
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Cabeçalho da Primeira Página</CardTitle>
          <CardDescription>Conteúdo livre com imagens, tabelas, formatação e placeholders.</CardDescription>
          <div className="flex items-center gap-2">
            <Checkbox id={idPrimeira} checked={cabecalho.primeiraPaginaHabilitada} disabled={bloqueado}
              onCheckedChange={valor => aoAlterar(atual => ({ ...atual, primeiraPaginaHabilitada: valor === true }), 'usuario')} />
            <Label htmlFor={idPrimeira}>Inserir na primeira página</Label>
          </div>
        </CardHeader>
        <CardContent>
          <EditorApresentacao {...contexto} id={`${prefixo}cabecalho-editor`} conteudo={cabecalho.primeiraPagina}
            aoAlterar={(html, origem) => aoAlterar(atual => ({ ...atual, primeiraPagina: html }), origem)} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Cabeçalho de Todas as Páginas</CardTitle>
          <CardDescription>No PDF, use {'{{pagina}}'} e {'{{totalPaginas}}'} para o contador de folhas.</CardDescription>
          <div className="flex items-center gap-2">
            <Checkbox id={idTodas} checked={cabecalho.todasPaginasHabilitadas} disabled={bloqueado}
              onCheckedChange={valor => aoAlterar(atual => ({ ...atual, todasPaginasHabilitadas: valor === true }), 'usuario')} />
            <Label htmlFor={idTodas}>Inserir em todas as páginas</Label>
          </div>
        </CardHeader>
        <CardContent>
          <EditorApresentacao {...contexto} id={`${prefixo}cabecalho-paginas-editor`} conteudo={cabecalho.todasPaginas}
            aoAlterar={(html, origem) => aoAlterar(atual => ({ ...atual, todasPaginas: html }), origem)} />
        </CardContent>
      </Card>
    </>
  );
}
