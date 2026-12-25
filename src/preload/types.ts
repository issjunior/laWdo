import type { AmbienteGdl } from '../shared/gdl/ambiente.js';
export type { ApiCorretor } from '../shared/types/corretor.types.js';
import type { FalhaListaRepsGdl } from '../shared/types/gdl-minhas-reps.types.js';
import type { FalhaPdf } from '../shared/types/pdf.types.js'
export type { RepsMesmoCasoGdl } from '../shared/gdl/reps-mesmo-caso.js';
export type { EstadoConexaoGdl } from '../shared/gdl/conexao.js';
import type { RespostaImportacaoTemplate } from '../shared/types/importacao-template.types.js';
import type { RespostaSalvarTemplateCompleto } from '../shared/types/template.types.js';

export type ImportarArquivoResponse = RespostaImportacaoTemplate;

export type SalvarTemplateCompletoResponse = RespostaSalvarTemplateCompleto;

/**
 * Tipos para os handlers IPC específicos de usuário
 */

export interface UserFilters {
  nome?: string
  email?: string
  matricula?: string
  cargo?: string
}

export interface PaginationOptions {
  page?: number
  limit?: number
  offset?: number
  orderBy?: string
  orderDirection?: 'ASC' | 'DESC'
}

export interface UserCreateData {
  nome: string
  email: string
  senha: string
  matricula?: string
  telefone?: string
  cargo?: string
  lotacao?: string
  forma_tratamento?: 'masculino' | 'feminino'
  username?: string
}

export interface UserUpdateData {
  nome?: string
  matricula?: string
  telefone?: string
  cargo?: string
  lotacao?: string
  forma_tratamento?: 'masculino' | 'feminino'
}

export interface UserProfileUpdateData {
  nome?: string
  email?: string
  matricula?: string
  telefone?: string
  cargo?: string
  lotacao?: string
  forma_tratamento?: 'masculino' | 'feminino'
  senha?: string
  senhaAtual?: string
}

export interface UserAvatarResponse {
  success: boolean
  data?: { foto_url: string }
  message?: string
  error?: string
}

export interface DashboardResponse<T> {
  success: boolean
  data?: T
  error?: string
}

interface LimiteUsoIaResposta {
  provedor: 'groq' | 'gemini'
  categoria: 'requisicoes' | 'tokens' | 'diario' | 'gasto' | 'desconhecido'
  tentarNovamenteEm?: number
  fonteTempo?: 'retry_info' | 'retry_after' | 'cabecalho_provedor'
  identificadorCota?: string
}

/**
 * Resposta padrão para operações de usuário
 */
export interface UserResponse<T = unknown> {
  success: boolean
  data?: T
  message?: string
  error?: string
  falhaPdf?: FalhaPdf
  limiteRequisicoes?: LimiteUsoIaResposta
  /** Blocos das figuras que a consulta de IA não conseguiu ler. */
  figurasIlegiveis?: string[]
  total?: number
}

export interface RespostaGdl<T = unknown> extends UserResponse<T> {
  falha?: FalhaListaRepsGdl
}

/**
 * Resultado paginado
 */
export interface PaginatedUserResponse<T = unknown> extends UserResponse<T> {
  pagination?: {
    page: number
    pageSize: number
    total: number
    totalPages: number
  }
}

/**
 * Tipos para os handlers IPC específicos de solicitante
 */
export interface SolicitanteFilters {
  nome?: string
  tipo?: string
}

export interface SolicitanteCreateData {
  nome: string
  tipo: string
  endereco?: string
  telefone?: string
  email?: string
}

export interface SolicitanteUpdateData {
  nome?: string
  tipo?: string
  endereco?: string
  telefone?: string
  email?: string
  ativo?: boolean
}

/**
 * Tipos para os handlers IPC específicos de tipo de exame
 */
export interface TipoExameCreateData {
  codigo: string
  nome: string
  descricao?: string
}

export interface TipoExameUpdateData {
  codigo?: string
  nome?: string
  descricao?: string
}

export type { ApiBkpLaudo } from '../shared/types/laudo-bkp.types.js';
export type { ApiGoogleDrive } from '../shared/types/google-drive.types.js';

export interface ApiCredenciaisGdl {
  excluirCredenciais: (ambiente: AmbienteGdl) => Promise<UserResponse>;
}
