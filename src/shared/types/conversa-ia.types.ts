import { z } from 'zod';
import { ACOES_IA, ESTADOS_CONSULTA_IA } from './ia.types.js';

/**
 * Formato da conversa gravada em arquivo. Fotos, miniaturas, HTML do documento, alvos de edição e
 * resultados temporários ficam de fora: o esquema estrito recusa qualquer campo não previsto.
 */
export const FORMATO_CONVERSA_IA = 1;

const identificador = z.string().min(1).max(200);

const evidencia = z.object({
  id: identificador,
  tipo: z.enum(['titulo', 'paragrafo', 'lista', 'tabela', 'figura', 'legenda', 'bloco']),
  ordem: z.number().int().min(0),
  secaoId: z.string().max(2000),
  secaoTitulo: z.string().max(2000),
  titulo: z.string().max(20_000),
  texto: z.string().max(100_000),
  ancora: z.string().max(2000),
  imagemId: identificador.optional(),
}).strict();

export const esquemaMensagemConversaIa = z.object({
  id: identificador,
  role: z.enum(['user', 'assistant']),
  content: z.string().max(200_000),
  timestamp: z.number(),
  acao: z.enum([...ACOES_IA, 'descrever_imagem']).optional(),
  contexto: z.object({ chave: z.string().max(2000), rotulo: z.string().max(2000) }).strict().optional(),
  evidencias: z.array(evidencia).max(500).optional(),
  estadoConsulta: z.enum(ESTADOS_CONSULTA_IA).optional(),
  modeloConsulta: z.string().max(200).optional(),
  perguntaConsulta: z.string().max(200_000).optional(),
  recomendacao: z.string().max(20_000).optional(),
  proximaPergunta: z.string().max(1000).optional(),
  limiteExcedido: z.number().int().optional(),
  protegido: z.boolean().optional(),
  aplicacao: z.literal('inserir').optional(),
  permiteAplicacao: z.boolean().optional(),
  inseridaEm: z.enum(['cursor', 'abaixo']).optional(),
  figura: z.object({ imagemId: identificador, ocorrenciaId: z.string().max(200).nullable() }).strict().optional(),
  figurasConsulta: z.object({
    enviadas: z.array(z.number().int()).max(5000),
    fora: z.array(z.number().int()).max(5000),
    qualidade: z.enum(['original', 'alta', 'equilibrada', 'economica', 'muito_economica']).optional(),
  }).strict().optional(),
}).strict();

export const esquemaMensagensConversaIa = z.array(esquemaMensagemConversaIa).max(2000);

export const esquemaArquivoConversaIa = z.object({
  formato: z.literal(FORMATO_CONVERSA_IA),
  mensagens: esquemaMensagensConversaIa,
}).strict();

export type MensagemConversaIa = z.infer<typeof esquemaMensagemConversaIa>;

export interface ConversaIaCarregada {
  mensagens: MensagemConversaIa[];
  /** Muda quando a conversa é encerrada ou substituída; gravações da geração anterior são recusadas. */
  geracao: number;
  /** Só laudos em elaboração guardam conversa. */
  persistente: boolean;
  aviso?: string;
}

export interface RespostaConversaIa<T = undefined> {
  success: boolean;
  data?: T;
  error?: string;
}
