import { useState, type Dispatch, type SetStateAction } from 'react';
import { AlertTriangle, Mic } from 'lucide-react';
import { toast } from 'sonner';
import { EstadoLeituraConfiguracaoIa } from '@/components/ai/configuracao/EstadoLeituraConfiguracaoIa';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { OpcaoCartao } from '@/components/ui/opcao-cartao';
import { RadioGroup } from '@/components/ui/radio-group';
import type { EstadoCarregamentoIa, MotivoErroCarregamentoIa } from '@/hooks/useConfiguracoesIa';
import type { ConfiguracaoPrivacidadeIa } from '@shared/types/ia.types';

interface Props {
  privacidade: ConfiguracaoPrivacidadeIa;
  onChange: Dispatch<SetStateAction<ConfiguracaoPrivacidadeIa>>;
  estado: EstadoCarregamentoIa;
  motivoErro: MotivoErroCarregamentoIa | null;
  tentarNovamente: () => void;
  onSalvo: (valor: ConfiguracaoPrivacidadeIa) => void;
}

export function SecaoPrivacidadeIa({ privacidade, onChange, estado, motivoErro, tentarNovamente, onSalvo }: Props) {
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // Valor corrompido bloqueia os envios à IA; regravar é a forma de sair dessa situação.
  const podeSalvar = estado === 'pronto' || motivoErro === 'valor_invalido';

  const salvar = async () => {
    if (!podeSalvar) return;
    setSalvando(true);
    setErro(null);
    try {
      const resposta = await window.ipcAPI.configuracao.salvar(
        'privacidade_ia',
        JSON.stringify(privacidade),
        'json',
        'Política de privacidade do conteúdo enviado à IA',
      );
      if (!resposta.success) throw new Error(resposta.error || 'Não foi possível salvar a privacidade do conteúdo.');
      onSalvo(privacidade);
      toast.success('Privacidade do conteúdo salva.');
    } catch (error: unknown) {
      setErro(error instanceof Error ? error.message : 'Erro inesperado');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <EstadoLeituraConfiguracaoIa estado={estado} motivoErro={motivoErro} nome="a privacidade" avisoValorInvalido="A preferência salva está corrompida, e os envios à IA estão bloqueados. Escolha a opção abaixo e salve novamente." tentarNovamente={tentarNovamente} />
        <RadioGroup
          aria-label="Privacidade do conteúdo enviado"
          value={privacidade.enviarConteudoIntegral ? 'integral' : 'protegido'}
          onValueChange={valor => { setErro(null); onChange({ versao: 1, enviarConteudoIntegral: valor === 'integral' }); }}
          className="md:grid-cols-2"
        >
          <OpcaoCartao value="protegido" titulo="Modo protegido">
            <span className="text-xs text-muted-foreground">Dados sensíveis do texto são mascarados antes do envio. Imagens não são enviadas, e a legenda e a descrição de figuras ficam desativadas.</span>
          </OpcaoCartao>
          <OpcaoCartao value="integral" titulo="Conteúdo integral">
            <span className="text-xs text-muted-foreground">Texto e imagens são enviados sem mascaramento, em qualquer modelo. Necessário para legenda e descrição de figuras.</span>
          </OpcaoCartao>
        </RadioGroup>
        <Alert>
          <Mic className="h-4 w-4" />
          <AlertTitle>Ditado por voz</AlertTitle>
          <AlertDescription>A gravação é enviada ao provedor para transcrição sem mascaramento, inclusive no Modo protegido. Nesse modo, evite ditar dados sensíveis. O laWdo não guarda o áudio.</AlertDescription>
        </Alert>
        <Alert className="border-amber-500/40 bg-amber-500/5 dark:border-amber-400/40 dark:bg-amber-500/10">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Antes de enviar dados periciais reais</AlertTitle>
          <AlertDescription>Confirme a autorização da instituição e o faturamento ativo do projeto da chave. Na cota gratuita do Gemini, o Google pode usar o conteúdo enviado e submetê-lo a revisão humana.</AlertDescription>
        </Alert>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
          <Button type="button" onClick={() => void salvar()} disabled={salvando || !podeSalvar}>
            {salvando ? 'Salvando...' : 'Salvar privacidade do conteúdo'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
