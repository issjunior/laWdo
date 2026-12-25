import { useContext, useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { acessoInstitucionalIndisponivel, MENSAGEM_ACESSO_REDE_GDL } from '@shared/gdl/acesso-institucional';
import { AlertTriangle, Info } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ContextoConexaoGdl } from '@/contexts/ConexaoGdlContext';
import { codigosFalhaListaRepsGdl, etapasFalhaListaRepsGdl, codigosSistemaFalhaGdl } from '@shared/types/gdl-minhas-reps.types';
import type { CodigoFalhaListaRepsGdl, FalhaListaRepsGdl } from '@shared/types/gdl-minhas-reps.types';

const esquemaFalha = z.object({
  falha: z.object({
    condicaoEsperada: z.literal('acesso_rede_institucional').optional(),
    codigo: z.enum(codigosFalhaListaRepsGdl),
    detalhes: z.string().min(1).max(240),
    referencia: z.string().uuid(),
    etapa: z.enum(etapasFalhaListaRepsGdl).optional(),
    codigoSistema: z.enum(codigosSistemaFalhaGdl).optional(),
    statusHttp: z.number().int().min(100).max(599).optional(),
    bloqueioTemporario: z.boolean().optional(),
    tentarNovamenteEmSegundos: z.number().int().min(1).max(60).optional(),
  }),
});

export interface FalhaListaGdlApresentavel extends Omit<FalhaListaRepsGdl, 'referencia'> {
  codigo: CodigoFalhaListaRepsGdl;
  detalhes: string;
  referencia?: string;
}

const mensagens: Record<CodigoFalhaListaRepsGdl, string> = {
  desativada: 'A listagem de REPs do GDL está desativada. Ative-a em API GDL para consultar novamente.',
  credenciais: 'Configure suas credenciais do GDL para consultar a lista de REPs.',
  credenciais_ilegiveis: 'As credenciais salvas do GDL não puderam ser lidas neste computador e não foram enviadas.',
  autenticacao: 'O GDL não concluiu a autenticação. Confira suas credenciais e tente novamente.',
  rede: 'Não foi possível alcançar o GDL. Confira a conexão e a VPN.',
  tempo_esgotado: 'O GDL demorou a responder. Tente atualizar a lista novamente.',
  limite_gdl: 'O GDL limitou temporariamente as consultas. Aguarde um pouco antes de atualizar.',
  servidor: 'O GDL não disponibilizou a lista de REPs neste momento. Tente novamente mais tarde.',
  sessao: 'A sessão da lista no GDL expirou. Atualize a lista novamente.',
  estrutura: 'Uma página do GDL mudou de formato e não pôde ser lida.',
  detalhes_reps: 'A lista foi encontrada, mas não foi possível consultar o código de exame de todas as REPs.',
  lista_inconsistente: 'A lista ou a configuração do GDL mudou durante a consulta. Atualize novamente.',
  cache_local: 'A lista foi consultada, mas não pôde ser salva neste computador.',
  certificado: 'O certificado de segurança do servidor do GDL foi recusado. Suas credenciais não foram enviadas nesta tentativa.',
  certificado_alterado: 'O certificado do GDL mudou. O acesso está pausado e suas credenciais não foram enviadas ao novo servidor.',
  inesperado: 'Não foi possível atualizar a lista de REPs do GDL.',
};

const orientacoes: Record<CodigoFalhaListaRepsGdl, string> = {
  desativada: 'Ative a listagem na página API GDL para ver suas REPs.',
  credenciais: 'Informe seu usuário e sua senha na página API GDL.',
  credenciais_ilegiveis: 'Informe login, senha e CPF novamente na página API GDL.',
  autenticacao: 'Confira o usuário e a senha cadastrados na página API GDL.',
  rede: 'Verifique o alcance da rede institucional antes de tentar novamente.',
  tempo_esgotado: 'O GDL não respondeu a tempo. Aguarde um pouco e tente novamente.',
  limite_gdl: 'Aguarde alguns minutos antes de consultar novamente.',
  servidor: 'O serviço do GDL está indisponível no momento. Tente mais tarde.',
  sessao: 'Atualize a lista para restabelecer o acesso ao GDL.',
  estrutura: 'A resposta do GDL não pôde ser lida. Tente novamente mais tarde.',
  detalhes_reps: 'Algumas informações não puderam ser confirmadas. Tente atualizar novamente.',
  lista_inconsistente: 'Atualize a lista para obter as informações mais recentes.',
  cache_local: 'Não foi possível guardar a lista neste computador. Tente novamente.',
  certificado: 'Confira a data e a hora do computador. Se estiverem corretas, informe a TI da instituição.',
  certificado_alterado: 'Confira o certificado com a TI ou com um colega e confirme para voltar a conectar.',
  inesperado: 'Tente atualizar novamente. Se o problema continuar, consulte os logs.',
};

export function normalizarFalhaListaGdl(resposta: unknown): FalhaListaGdlApresentavel {
  const validacao = esquemaFalha.safeParse(resposta);
  if (validacao.success) {
    const falha = validacao.data.falha;
    if (!['rede', 'tempo_esgotado'].includes(falha.codigo) || !acessoInstitucionalIndisponivel(falha)) delete falha.condicaoEsperada;
    return falha;
  }
  return {
    codigo: 'inesperado',
    detalhes: 'A resposta de erro não trouxe detalhes suficientes. Consulte o log do aplicativo.',
  };
}

interface GdlFalhaListaAlertProps {
  falha: FalhaListaGdlApresentavel;
  listaSalva: boolean;
  onTentarNovamente: () => void;
  onConfigurarCredenciais: () => void;
}

export function GdlFalhaListaAlert({ falha, listaSalva, onTentarNovamente, onConfigurarCredenciais }: GdlFalhaListaAlertProps) {
  const [detalhesAbertos, setDetalhesAbertos] = useState(false);
  const conexao = useContext(ContextoConexaoGdl);
  const conferirCertificado = falha.codigo === 'certificado_alterado' && conexao?.estado?.certificadoPendente ? conexao.conferirCertificado : null;
  const [segundosRestantes, setSegundosRestantes] = useState<number | null>(null);
  const onTentarNovamenteAtual = useRef(onTentarNovamente);
  const tentativaAutomaticaRealizada = useRef<string | null>(null);
  const esperada = falha.condicaoEsperada === 'acesso_rede_institucional';
  const Icone = esperada ? Info : AlertTriangle;
  const configurarCredenciais = falha.codigo === 'credenciais' || falha.codigo === 'credenciais_ilegiveis' || falha.codigo === 'autenticacao' || falha.codigo === 'desativada';

  useEffect(() => {
    onTentarNovamenteAtual.current = onTentarNovamente;
  }, [onTentarNovamente]);

  useEffect(() => {
    const segundosIniciais = falha.bloqueioTemporario ? falha.tentarNovamenteEmSegundos ?? null : null;
    setSegundosRestantes(segundosIniciais);
    if (segundosIniciais === null) return;

    const inicio = Date.now();
    const chaveTentativa = falha.referencia ?? `${falha.codigo}:${segundosIniciais}`;
    const temporizador = window.setInterval(() => {
      const decorridos = Math.floor((Date.now() - inicio) / 1000);
      const proximo = Math.max(0, segundosIniciais - decorridos);
      setSegundosRestantes(proximo);
      if (proximo === 0) {
        window.clearInterval(temporizador);
        if (tentativaAutomaticaRealizada.current !== chaveTentativa) {
          tentativaAutomaticaRealizada.current = chaveTentativa;
          onTentarNovamenteAtual.current();
        }
      }
    }, 250);

    return () => window.clearInterval(temporizador);
  }, [falha.bloqueioTemporario, falha.codigo, falha.referencia, falha.tentarNovamenteEmSegundos]);

  return (
    <Alert role={esperada ? "status" : "alert"} variant={esperada ? "default" : "atencao"} className={esperada ? "shrink-0 bg-muted/40" : "shrink-0"}>
      <AlertDescription className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Icone className={`h-4 w-4 shrink-0 ${esperada ? "" : "text-amber-600 dark:text-amber-400"}`} />
          <p className="min-w-0 flex-[1_1_20rem]">
            {esperada ? MENSAGEM_ACESSO_REDE_GDL : mensagens[falha.codigo]} {listaSalva ? 'Exibindo a última lista salva.' : 'Nenhuma lista salva disponível.'}
            {segundosRestantes !== null && <span className="ml-2 inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 font-semibold text-primary">
              {segundosRestantes > 0 ? <>Nova tentativa em <span className="tabular-nums">{segundosRestantes} s</span></> : 'Nova tentativa disponível'}
            </span>}
          </p>
          <div className="flex shrink-0 flex-wrap gap-2">
            {conferirCertificado && <Button size="sm" onClick={conferirCertificado}>Conferir certificado</Button>}
            {falha.codigo !== 'desativada' && !conferirCertificado && <Button variant="outline" size="sm" onClick={onTentarNovamente}>Tentar novamente</Button>}
            {configurarCredenciais && <Button variant="outline" size="sm" onClick={onConfigurarCredenciais}>{falha.codigo === 'desativada' ? 'Abrir API GDL' : 'Configurar GDL'}</Button>}
            <Button variant="outline" size="sm" aria-expanded={detalhesAbertos} onClick={() => setDetalhesAbertos(!detalhesAbertos)}>
              {detalhesAbertos ? 'Ocultar detalhes' : 'Detalhes'}
            </Button>
          </div>
        </div>
        {detalhesAbertos && <div className="max-w-full overflow-x-auto whitespace-nowrap rounded-md border bg-background p-2 text-xs text-muted-foreground">
          <span>{esperada ? MENSAGEM_ACESSO_REDE_GDL : orientacoes[falha.codigo]}<span> Código: {falha.codigo}{falha.codigoSistema ? ` (${falha.codigoSistema})` : ''}. {falha.referencia ? `Referência: ${falha.referencia}` : ''}</span></span>
        </div>}
      </AlertDescription>
    </Alert>
  );
}
