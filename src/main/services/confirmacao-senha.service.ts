import bcrypt from 'bcrypt';
import type { UserRow } from '../types/database.js';
import { MENSAGEM_ESPERA_SENHA, tentativasSenhaService } from './tentativas-senha.service.js';
import { userService } from './user.service.js';

export interface RecusaSenha {
  success: false;
  senhaRecusada: true;
  error: string;
  esperaMs: number;
}

/** Confere a senha da conta local, sujeita ao limite de tentativas comum a todas as telas. */
export function verificarSenhaDaConta(senha: string, usuario: UserRow) {
  const senhaHash = usuario.senha_hash || '';
  return tentativasSenhaService.verificar(async () => {
    const senhaCorreta = /^\$2[aby]\$/.test(senhaHash) ? await bcrypt.compare(senha, senhaHash) : senha === senhaHash;
    return senhaCorreta || null;
  });
}

export function laudoExigeSenhaParaExcluir(status: string): boolean {
  return status === 'Concluído' || status === 'Entregue';
}

/** O laudo passou a exigir senha entre a conferência inicial e a transação da exclusão. */
export class ErroSenhaExigida extends Error {
  constructor() {
    super('O laudo está concluído ou entregue. Digite sua senha para excluí-lo.');
    this.name = 'ErroSenhaExigida';
  }
}

export function recusarSenha(error: string, esperaMs = 0): RecusaSenha {
  return { success: false, senhaRecusada: true, error, esperaMs };
}

/** Devolve a recusa a repassar ao renderer ou `null` quando a senha confere. Senha ausente não conta como tentativa. */
export async function conferirSenhaExclusao(usuarioId: string, senha: unknown): Promise<RecusaSenha | null> {
  if (typeof senha !== 'string' || !senha) return recusarSenha(new ErroSenhaExigida().message);
  const usuario = await userService.findById(usuarioId);
  if (!usuario) throw new Error('Usuário não encontrado');
  const verificacao = await verificarSenhaDaConta(senha, usuario);
  if (verificacao.situacao === 'correta') return null;
  return recusarSenha(verificacao.situacao === 'aguardando' ? MENSAGEM_ESPERA_SENHA : 'Senha incorreta.', verificacao.esperaMs);
}
