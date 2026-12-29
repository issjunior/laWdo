import { MensagemCurta } from '@/components/ui/mensagem-curta';
import { Alert, AlertDescription } from '@/components/ui/alert';
import React, { useState } from 'react';
import { Images } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  CHAVE_INSTRUCOES_FIGURAS_IA,
  INSTRUCOES_FIGURAS_IA_PADRAO,
  LIMITE_PALAVRAS_MAXIMO,
  TAMANHO_MAXIMO_INSTRUCAO_IA,
  instrucaoFiguraIaValida,
  instrucoesFigurasIaValidas,
  type FinalidadeFiguraIa,
  type InstrucaoFiguraIa,
  type InstrucoesFigurasIa,
} from '@shared/types/ia-figuras.types';

const ACOES: Array<{ finalidade: FinalidadeFiguraIa; titulo: string; ajuda: string }> = [
  { finalidade: 'legenda', titulo: 'Legenda', ajuda: 'Uma linha, aplicada direto na figura, sem o número.' },
  { finalidade: 'descricao', titulo: 'Descrição', ajuda: 'Texto para revisar e inserir, sem alterar legenda ou numeração.' },
];

interface Props {
  instrucoes: InstrucoesFigurasIa;
  onChange: React.Dispatch<React.SetStateAction<InstrucoesFigurasIa>>;
  podeSalvar: boolean;
  estadoLeitura: React.ReactNode;
  onSalvo?: (instrucoes: InstrucoesFigurasIa) => void;
}

export function InstrucoesFigurasIaCard({ instrucoes, onChange, podeSalvar, estadoLeitura, onSalvo }: Props) {
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const validas = instrucoesFigurasIaValidas(instrucoes);
  const alterar = (finalidade: FinalidadeFiguraIa, campos: Partial<InstrucaoFiguraIa>) => {
    setErro(null);
    onChange(atuais => ({ ...atuais, [finalidade]: { ...atuais[finalidade], ...campos } }));
  };

  const salvar = async () => {
    if (!validas || !podeSalvar) return;
    setSalvando(true);
    setErro(null);
    try {
      const resposta = await window.ipcAPI.configuracao.salvar(CHAVE_INSTRUCOES_FIGURAS_IA, JSON.stringify(instrucoes), 'json', 'Instruções de legenda e descrição de figuras');
      if (!resposta.success) throw new Error(resposta.error || 'Não foi possível salvar as instruções.');
      onSalvo?.(instrucoes);
      toast.success('Instruções de figuras salvas.');
    } catch (error: unknown) {
      setErro(error instanceof Error ? error.message : 'Erro inesperado');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <Images size={18} className="text-primary" />
          Legenda e descrição de figuras
        </CardTitle>
        <CardDescription>Oriente cada ação separadamente. O limite de palavras prevalece sobre a instrução.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {estadoLeitura}
        <div className="grid gap-5 md:grid-cols-2">
          {ACOES.map(({ finalidade, titulo, ajuda }) => {
            const item = instrucoes[finalidade];
            const idTexto = `instrucao-figura-${finalidade}`;
            const idLimite = `limite-figura-${finalidade}`;
            return (
              <fieldset key={finalidade} className="space-y-3 rounded-lg border p-4">
                <legend className="px-1 text-sm font-medium">{titulo}</legend>
                <p className="text-xs text-muted-foreground">{ajuda}</p>
                <div className="space-y-2">
                  <Label htmlFor={idTexto}>Instrução da {titulo.toLowerCase()}</Label>
                  <Textarea id={idTexto} rows={4} value={item.instrucao} maxLength={TAMANHO_MAXIMO_INSTRUCAO_IA} onChange={evento => alterar(finalidade, { instrucao: evento.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={idLimite}>Máximo de palavras da {titulo.toLowerCase()}</Label>
                  <Input id={idLimite} type="number" min={1} max={LIMITE_PALAVRAS_MAXIMO} step={1} className="w-28" value={Number.isNaN(item.maxPalavras) ? '' : item.maxPalavras} onChange={evento => alterar(finalidade, { maxPalavras: evento.target.value === '' ? Number.NaN : Number(evento.target.value) })} />
                </div>
                {!instrucaoFiguraIaValida(item) && (
                  <MensagemCurta role="alert">Preencha a instrução e use um número inteiro entre 1 e {LIMITE_PALAVRAS_MAXIMO}.</MensagemCurta>
                )}
                <Button type="button" variant="ghost" size="sm" onClick={() => alterar(finalidade, INSTRUCOES_FIGURAS_IA_PADRAO[finalidade])}>
                  Restaurar padrão da {titulo.toLowerCase()}
                </Button>
              </fieldset>
            );
          })}
        </div>
        {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button type="button" onClick={() => void salvar()} disabled={salvando || !podeSalvar || !validas}>
            {salvando ? 'Salvando...' : 'Salvar instruções de figuras'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
