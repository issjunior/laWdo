import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { converterPlaceholdersTextuais } from '@/lib/utils';
import { MODELO_FECHAMENTO_LAUDO } from '@shared/configuracoes/apresentacao-laudo';
import { EditorApresentacao, type ContextoEditor, type OrigemAlteracao } from './EditorApresentacao';
import type { RascunhoFechamento } from './rascunho-fechamento';

interface CamposFechamentoProps extends ContextoEditor {
  fechamento: RascunhoFechamento;
  salvando: boolean;
  aoAlterar: (alterar: (atual: RascunhoFechamento) => RascunhoFechamento, origem?: OrigemAlteracao) => void;
  rotuloInserir: string;
  avisoDesativado: string;
  descricao: string;
  /** Diferencia os identificadores quando os campos aparecem fora da página de configuração. */
  prefixo?: string;
}

export function CamposFechamento({ fechamento, salvando, aoAlterar, rotuloInserir, avisoDesativado, descricao, prefixo = '', ...contexto }: CamposFechamentoProps) {
  const { carregando, carregado, chaves } = contexto;
  const idInserir = `${prefixo}inserir-fechamento`;
  const idEspacamento = `${prefixo}espacamento-fechamento`;
  return (
    <>
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Checkbox id={idInserir} checked={fechamento.habilitado} disabled={!carregado || salvando}
            onCheckedChange={valor => aoAlterar(atual => ({ ...atual, habilitado: valor === true }), 'usuario')} />
          <Label htmlFor={idInserir}>{rotuloInserir}</Label>
        </div>
        {!carregando && !fechamento.habilitado && <p className="text-sm text-muted-foreground">{avisoDesativado}</p>}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Fechamento do laudo</CardTitle>
          <CardDescription>{descricao}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={!carregado || salvando || Boolean(fechamento.conteudo.trim())}
              onClick={() => aoAlterar(atual => ({ ...atual, conteudo: converterPlaceholdersTextuais(MODELO_FECHAMENTO_LAUDO, chaves) }), 'usuario')}>
              Inserir modelo de fechamento
            </Button>
          </div>
          <EditorApresentacao {...contexto} id={`${prefixo}fechamento-editor`} conteudo={fechamento.conteudo}
            aoAlterar={(html, origem) => aoAlterar(atual => ({ ...atual, conteudo: html }), origem)} />
          <div className="max-w-xs space-y-2">
            <Label htmlFor={idEspacamento}>Espaçamento acima (pontos)</Label>
            <Input id={idEspacamento} type="number" min={0} max={300} step={1} value={fechamento.espacamento} disabled={!carregado || salvando}
              onChange={evento => { const espacamento = evento.target.value; aoAlterar(atual => ({ ...atual, espacamento }), 'usuario'); }} />
          </div>
        </CardContent>
      </Card>
    </>
  );
}
