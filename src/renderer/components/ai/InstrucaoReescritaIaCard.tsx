import { MensagemCurta } from '@/components/ui/mensagem-curta';
import { Alert, AlertDescription } from '@/components/ui/alert';
import React, { useState } from 'react';
import { PenLine } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { TAMANHO_MAXIMO_INSTRUCAO_IA } from '@shared/types/ia-figuras.types';
import {
  CHAVE_INSTRUCAO_REESCRITA_IA,
  INSTRUCAO_REESCRITA_IA_PADRAO,
  instrucaoReescritaIaValida,
  type InstrucaoReescritaIa,
} from '@shared/types/ia-reescrita.types';

interface Props {
  instrucao: InstrucaoReescritaIa;
  onChange: React.Dispatch<React.SetStateAction<InstrucaoReescritaIa>>;
  podeSalvar: boolean;
  estadoLeitura: React.ReactNode;
  onSalvo?: (instrucao: InstrucaoReescritaIa) => void;
}

export function InstrucaoReescritaIaCard({ instrucao, onChange, podeSalvar, estadoLeitura, onSalvo }: Props) {
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const valida = instrucaoReescritaIaValida(instrucao);

  const salvar = async () => {
    if (!valida || !podeSalvar) return;
    setSalvando(true);
    setErro(null);
    try {
      const resposta = await window.ipcAPI.configuracao.salvar(CHAVE_INSTRUCAO_REESCRITA_IA, JSON.stringify(instrucao), 'json', 'Instrução de redação da reescrita');
      if (!resposta.success) throw new Error(resposta.error || 'Não foi possível salvar a instrução.');
      onSalvo?.(instrucao);
      toast.success('Instrução de reescrita salva.');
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
          <PenLine size={18} className="text-primary" />
          Reescrita de seleção
        </CardTitle>
        <CardDescription>Vale para Reescrever seleção e seus atalhos, exceto Ortografia.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {estadoLeitura}
        <Label htmlFor="instrucao-reescrita">Instrução de redação</Label>
        <Textarea id="instrucao-reescrita" rows={4} value={instrucao.instrucao} maxLength={TAMANHO_MAXIMO_INSTRUCAO_IA} onChange={evento => { setErro(null); onChange({ versao: 1, instrucao: evento.target.value }); }} />
        {!valida && <MensagemCurta role="alert">Preencha a instrução.</MensagemCurta>}
        {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
        <div className="flex flex-wrap justify-between gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => { setErro(null); onChange(INSTRUCAO_REESCRITA_IA_PADRAO); }}>
            Restaurar padrão da reescrita
          </Button>
          <Button type="button" onClick={() => void salvar()} disabled={salvando || !podeSalvar || !valida}>
            {salvando ? 'Salvando...' : 'Salvar instrução de reescrita'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
