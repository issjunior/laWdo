import * as React from 'react';
import { AlertTriangle } from 'lucide-react';

import { ComparacaoTamanhos, type OpcaoTamanho } from '@/components/imagens/ComparacaoTamanhos';
import { usePreferenciaImagem, type DefinicaoPreferenciaImagem } from '@/components/imagens/usePreferenciaImagem';
import { AjudaTooltip } from '@/components/ui/ajuda-tooltip';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { OpcaoCartao } from '@/components/ui/opcao-cartao';
import { RadioGroup } from '@/components/ui/radio-group';

export interface OpcaoImagem<T extends string> extends OpcaoTamanho {
  valor: T;
  limite: string;
}

interface Props<T extends string> {
  titulo: string;
  alcance: string;
  ajuda: React.ReactNode;
  /** Completa a frase "Não foi possível carregar ...". */
  nome: string;
  rotuloGrupo: string;
  rotuloSalvar: string;
  /** Da maior para a menor resolução. */
  opcoes: OpcaoImagem<T>[];
  definicao: DefinicaoPreferenciaImagem<T>;
  avisos?: (valor: T) => React.ReactNode;
}

export function BlocoPreferenciaImagem<T extends string>({ titulo, alcance, ajuda, nome, rotuloGrupo, rotuloSalvar, opcoes, definicao, avisos }: Props<T>) {
  const { estado, valor, invalido, salvando, mensagem, alterado, escolher, salvar, recarregar } = usePreferenciaImagem(definicao);
  const bloqueado = estado !== 'pronto' || salvando;

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center gap-2 space-y-0 pb-4">
        <CardTitle className="text-lg">{titulo}</CardTitle>
        <Badge variant="secondary">{alcance}</Badge>
        <AjudaTooltip rotulo={`Ajuda sobre ${titulo}`}>{ajuda}</AjudaTooltip>
      </CardHeader>
      <CardContent className="space-y-3">
        {estado === 'erro' && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Não foi possível carregar {nome}</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center gap-3">
              O salvamento está bloqueado até a leitura ser concluída.
              <Button type="button" variant="outline" size="sm" onClick={() => void recarregar()}>Tentar novamente</Button>
            </AlertDescription>
          </Alert>
        )}
        {invalido && (
          <Alert role="status">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>A preferência salva está em formato inválido. Escolha uma opção e salve novamente.</AlertDescription>
          </Alert>
        )}
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_13rem]">
          <div className="space-y-3">
            <RadioGroup aria-label={rotuloGrupo} value={valor} onValueChange={novo => escolher(novo as T)} disabled={bloqueado} className="grid-cols-2 xl:grid-cols-[repeat(auto-fit,minmax(8rem,1fr))]">
              {opcoes.map(opcao => (
                <OpcaoCartao key={opcao.valor} value={opcao.valor} titulo={opcao.rotulo}>
                  <span className="text-xs text-muted-foreground">{opcao.limite}</span>
                  {opcao.valor === definicao.padrao && <Badge variant="outline" className="px-1.5 py-0 text-[10px] font-normal">Padrão</Badge>}
                </OpcaoCartao>
              ))}
            </RadioGroup>
            {avisos && <div className="space-y-1 text-xs text-muted-foreground">{avisos(valor)}</div>}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" disabled={bloqueado} onClick={() => void salvar()}>{rotuloSalvar}</Button>
              {alterado && <span className="text-xs font-medium text-muted-foreground">Alteração não salva</span>}
              {mensagem && <p role={mensagem.erro ? 'alert' : 'status'} className={`text-sm ${mensagem.erro ? 'text-destructive' : 'text-muted-foreground'}`}>{mensagem.texto}</p>}
            </div>
          </div>
          <ComparacaoTamanhos opcoes={opcoes} selecionado={valor} />
        </div>
      </CardContent>
    </Card>
  );
}
