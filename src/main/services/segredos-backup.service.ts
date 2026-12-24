import { pareceSegredoCifrado } from '../utils/segredo-cifrado.js';
import { configuracaoService } from './configuracao.service.js';
import { safeStorageService } from './safe-storage.service.js';

/** Lista única dos segredos que os backups completo e de configuração transportam em forma portável. */
export const CHAVES_SEGREDOS_BACKUP: ReadonlySet<string> = new Set([
  'api_key_groq', 'api_key_gemini',
  'gdl_login_producao', 'gdl_login_homologacao',
  'gdl_senha_producao', 'gdl_senha_homologacao',
  'gdl_cpf_usuario_producao', 'gdl_cpf_usuario_homologacao',
]);

/** Um segredo que este computador não consegue ler fica fora do backup, em vez de ser copiado como se fosse válido. */
export async function lerSegredoPortatil(chave: string): Promise<string | null> {
  const valor = await configuracaoService.obter(chave);
  return valor && !pareceSegredoCifrado(valor) ? valor : null;
}

/** Backups antigos trazem login e CPF já cifrados; cifrá-los de novo os tornaria ilegíveis até no computador de origem. */
export function protegerSegredoRestaurado(valor: string): string {
  return pareceSegredoCifrado(valor) ? valor : safeStorageService.encrypt(valor);
}

/** Versões antigas gravavam o login como texto comum; sem o tipo protegido, ele não seria decifrado na leitura. */
export function tipoSegredoRestaurado(chave: string): 'api_key' | 'senha' {
  return chave.startsWith('api_key_') ? 'api_key' : 'senha';
}
