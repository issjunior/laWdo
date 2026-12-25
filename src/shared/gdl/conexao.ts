import { z } from 'zod';
import { MENSAGEM_ACESSO_REDE_GDL } from './acesso-institucional.js';

export const INTERVALO_CONEXAO_GDL_MS = 60_000;
export const MENSAGEM_CREDENCIAIS_ILEGIVEIS = 'As credenciais salvas do GDL não puderam ser lidas neste computador e não foram enviadas. Informe seu login, sua senha e seu CPF novamente na página API GDL.';

const esquemaAcessoAutenticadoGdl = z.object({
  origem: z.enum(['api', 'web']),
  resultado: z.enum(['sucesso', 'rejeitada', 'falha']),
  realizadaEm: z.string().datetime(),
  confirmadoEm: z.string().datetime().nullable(),
  rejeicaoPendente: z.boolean(),
  motivo: z.string().optional(),
  condicaoEsperada: z.literal('acesso_rede_institucional').optional(),
});
export type AcessoAutenticadoGdl = z.infer<typeof esquemaAcessoAutenticadoGdl>;

const esquemaCertificadoGdl = z.object({
  impressaoDigital: z.string().min(1),
  impressaoHexadecimal: z.string().min(1),
  emissor: z.string(),
  validoAte: z.string().datetime(),
});
const esquemaCertificadoPendenteGdl = z.object({
  atual: esquemaCertificadoGdl,
  anterior: esquemaCertificadoGdl.nullable(),
});
export type CertificadoGdl = z.infer<typeof esquemaCertificadoGdl>;
export type CertificadoPendenteGdl = z.infer<typeof esquemaCertificadoPendenteGdl>;

export const esquemaEstadoConexaoGdl = z.object({
  ambiente: z.enum(['producao', 'homologacao']),
  revisao: z.number().int().nonnegative(),
  versaoEstado: z.number().int().nonnegative(),
  rede: z.enum(['desconhecida', 'acessivel', 'indisponivel']),
  redeVerificadaEm: z.string().datetime().nullable(),
  credenciais: z.enum(['ausentes', 'ilegiveis', 'pendentes', 'validadas', 'rejeitadas']),
  credenciaisValidadasEm: z.string().datetime().nullable(),
  web: z.enum(['desconhecida', 'disponivel', 'atencao']),
  verificando: z.boolean(),
  ultimoTesteRede: z.object({
    sucesso: z.boolean(),
    verificadoEm: z.string().datetime(),
    duracaoMs: z.number().finite().nonnegative(),
  }).nullable().optional(),
  acessoAutenticado: esquemaAcessoAutenticadoGdl.nullable().optional(),
  certificadoPendente: esquemaCertificadoPendenteGdl.optional(),
});

export type EstadoConexaoGdl = z.infer<typeof esquemaEstadoConexaoGdl>;
export type AparenciaConexaoGdl = 'desconhecida' | 'disponivel' | 'atencao' | 'indisponivel' | 'acessivel';

export function apresentarConexaoGdl(estado: EstadoConexaoGdl | null): {
  aparencia: AparenciaConexaoGdl; mensagem: string; orientacao: string | null; problemaCredenciais?: 'ausentes' | 'ilegiveis' | 'rejeitadas';
} {
  if (estado?.credenciais === 'ausentes') return {
    aparencia: 'atencao', mensagem: 'Configure seu acesso ao GDL', problemaCredenciais: 'ausentes',
    orientacao: 'Informe seu login, sua senha e seu CPF na página API GDL.',
  };
  if (estado?.credenciais === 'ilegiveis') return {
    aparencia: 'atencao', mensagem: 'Informe seu acesso ao GDL novamente', problemaCredenciais: 'ilegiveis',
    orientacao: MENSAGEM_CREDENCIAIS_ILEGIVEIS,
  };
  if (estado?.certificadoPendente) return {
    aparencia: 'atencao', mensagem: 'O certificado do GDL mudou',
    orientacao: 'O acesso está pausado e suas credenciais não foram enviadas ao novo servidor. Confira o certificado para continuar.',
  };
  const acesso = estado?.acessoAutenticado;
  const falhaDeRedeSuperada = acesso?.resultado === 'falha'
    && (acesso.motivo === 'rede' || acesso.motivo === 'tempo_esgotado')
    && estado?.rede === 'acessivel'
    && estado.redeVerificadaEm !== null
    && Date.parse(estado.redeVerificadaEm) > Date.parse(acesso.realizadaEm);
  if (acesso?.resultado === 'rejeitada' || acesso?.rejeicaoPendente || (!acesso && estado?.credenciais === 'rejeitadas')) return {
    aparencia: 'atencao', mensagem: 'Confira suas credenciais', problemaCredenciais: 'rejeitadas',
    orientacao: 'Confira seu login e sua senha na página API GDL e salve as configurações.',
  };
  if (acesso?.resultado === 'falha' && !falhaDeRedeSuperada) return {
    aparencia: acesso.motivo === 'rede' || acesso.motivo === 'tempo_esgotado' ? 'indisponivel' : 'atencao',
    mensagem: 'Não foi possível recuperar dados do GDL',
    orientacao: acesso.condicaoEsperada === 'acesso_rede_institucional' ? MENSAGEM_ACESSO_REDE_GDL
      : acesso.motivo === 'certificado' ? 'O certificado de segurança do servidor do GDL foi recusado. Confira a data e a hora do computador; se estiverem corretas, informe a TI da instituição.'
      : 'A última consulta ao GDL não foi concluída. Consulte os detalhes da operação e tente novamente.',
  };
  if (estado?.rede === 'indisponivel') return {
    aparencia: 'indisponivel', mensagem: 'Não foi possível conectar ao GDL', orientacao: MENSAGEM_ACESSO_REDE_GDL,
  };
  if (acesso?.resultado === 'sucesso' && acesso.confirmadoEm) return {
    aparencia: 'disponivel', mensagem: 'Acesso ao GDL confirmado', orientacao: null,
  };
  if (estado?.rede === 'acessivel') return {
    aparencia: 'acessivel', mensagem: 'Conexão disponível', orientacao: null,
  };
  return { aparencia: 'desconhecida', mensagem: 'Teste sua conexão com o GDL', orientacao: null };
}

export function aparenciaConexaoGdl(estado: EstadoConexaoGdl | null): AparenciaConexaoGdl {
  return apresentarConexaoGdl(estado).aparencia;
}
