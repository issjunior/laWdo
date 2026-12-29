import { Alert, AlertDescription } from '@/components/ui/alert';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { toast } from 'sonner';
import { EstadoLeituraConfiguracaoIa } from '@/components/ai/configuracao/EstadoLeituraConfiguracaoIa';
import { AjudaTooltip } from '@/components/ui/ajuda-tooltip';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import type { EstadoCarregamentoIa, MotivoErroCarregamentoIa } from '@/hooks/useConfiguracoesIa';
import { PERFIL_RESPOSTA_IA_PADRAO, type PerfilRespostaIa } from '@shared/types/ia.types';

interface Props {
  perfil: PerfilRespostaIa;
  onChange: Dispatch<SetStateAction<PerfilRespostaIa>>;
  estado: EstadoCarregamentoIa;
  motivoErro: MotivoErroCarregamentoIa | null;
  tentarNovamente: () => void;
  temperaturaTemEfeito: boolean;
  onSalvo: (valor: PerfilRespostaIa) => void;
}

export function SecaoRespostasIa({ perfil, onChange, estado, motivoErro, tentarNovamente, temperaturaTemEfeito, onSalvo }: Props) {
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const temperatura = perfil.temperatura ?? 0.2;

  const alterar = (campos: Partial<PerfilRespostaIa>) => {
    setErro(null);
    onChange(atual => ({ ...atual, ...campos }));
  };

  const salvar = async () => {
    if (estado !== 'pronto') return;
    setSalvando(true);
    setErro(null);
    try {
      const resposta = await window.ipcAPI.ia.salvarPerfil(perfil);
      if (!resposta.success) throw new Error(resposta.error || 'Erro ao salvar preferências das respostas');
      onSalvo(perfil);
      toast.success('Preferências das respostas salvas com sucesso!');
    } catch (error: unknown) {
      setErro(error instanceof Error ? error.message : 'Erro inesperado');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-5 p-6">
        <EstadoLeituraConfiguracaoIa estado={estado} motivoErro={motivoErro} nome="as preferências das respostas" tentarNovamente={tentarNovamente} />
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <div className="flex h-5 items-center gap-1.5">
              <Label htmlFor="tom-resposta">Tom</Label>
              <AjudaTooltip rotulo="Ajuda sobre os tons de resposta">
                <p><strong>Técnico-pericial:</strong> redação objetiva, impessoal e adequada a laudos.</p>
                <p><strong>Formal:</strong> linguagem mais solene e institucional.</p>
                <p><strong>Direto:</strong> frases curtas, simples e sem rodeios.</p>
              </AjudaTooltip>
            </div>
            <Select value={perfil.tom} onValueChange={tom => alterar({ tom: tom as PerfilRespostaIa['tom'] })}>
              <SelectTrigger id="tom-resposta"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="tecnico_pericial">Técnico-pericial</SelectItem>
                <SelectItem value="formal">Formal</SelectItem>
                <SelectItem value="direto">Direto</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <div className="flex h-5 items-center">
              <Label htmlFor="detalhamento-resposta">Detalhamento</Label>
            </div>
            <Select value={perfil.detalhamento} onValueChange={detalhamento => alterar({ detalhamento: detalhamento as PerfilRespostaIa['detalhamento'] })}>
              <SelectTrigger id="detalhamento-resposta"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="conciso">Conciso</SelectItem>
                <SelectItem value="equilibrado">Equilibrado</SelectItem>
                <SelectItem value="detalhado">Detalhado</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-medium">Temperatura</span>
            <AjudaTooltip rotulo="Ajuda sobre temperatura">
              <p>Controla a variação das respostas. Valores menores tornam a IA mais consistente; valores maiores permitem respostas mais variadas.</p>
            </AjudaTooltip>
          </div>
          {temperaturaTemEfeito ? (
            <div className="flex items-center gap-3">
              <Slider min={0} max={1} step={0.1} value={[temperatura]} onValueChange={([valor]) => alterar({ temperatura: valor })} aria-label="Temperatura da resposta" />
              <span className="w-8 text-right text-sm tabular-nums">{temperatura.toFixed(1)}</span>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">O modelo salvo não utiliza este ajuste.</p>
          )}
        </div>
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <Label htmlFor="instrucoes-personalizadas">Instruções personalizadas</Label>
            <AjudaTooltip rotulo="Ajuda sobre instruções personalizadas">
              <p>Use este campo para orientar respostas específicas, como priorizar frases curtas, destacar limitações ou adotar uma terminologia técnica.</p>
            </AjudaTooltip>
          </div>
          <Textarea id="instrucoes-personalizadas" value={perfil.instrucoesPersonalizadas} maxLength={2000} onChange={evento => alterar({ instrucoesPersonalizadas: evento.target.value })} placeholder="Ex.: priorize frases curtas e linguagem impessoal." />
          <p className="text-xs text-muted-foreground">{perfil.instrucoesPersonalizadas.length}/2000 caracteres</p>
        </div>
        {erro && <Alert variant="destructive"><AlertDescription>{erro}</AlertDescription></Alert>}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
          <Button type="button" variant="outline" onClick={() => { setErro(null); onChange(PERFIL_RESPOSTA_IA_PADRAO); }}>Restaurar padrão</Button>
          <Button type="button" onClick={() => void salvar()} disabled={salvando || estado !== 'pronto'}>{salvando ? 'Salvando...' : 'Salvar preferências'}</Button>
        </div>
      </CardContent>
    </Card>
  );
}
