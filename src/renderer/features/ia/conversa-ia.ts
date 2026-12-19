/** Regras puras da conversa do laudo: hierarquia das seções, memória e validade das respostas. */
import type { ChatMessage } from '@/components/ai/tipos-conversa';
import { normalizarTituloSecao } from '@/lib/estrutura-laudo';
import { ESCOPO_DOCUMENTO } from './adaptador-editor-laudo';
import { assinaturaFigura } from './figuras-consulta';

export const ROTULO_DOCUMENTO = 'Laudo inteiro';
const LIMITE_MEMORIA = 3;

export interface NoSecaoIa {
  chave: string;
  chavePai: string | null;
  titulo: string;
}

/** Cada seção seguida das suas subseções, que é a ordem em que aparecem no documento. */
export function ordenarEmArvore<T extends NoSecaoIa>(nos: T[]): T[] {
  const chaves = new Set(nos.map(no => no.chave));
  const ordenados: T[] = [];
  const visitados = new Set<T>();
  const incluir = (no: T) => {
    if (visitados.has(no)) return;
    visitados.add(no);
    ordenados.push(no);
    nos.filter(filho => filho.chavePai === no.chave).forEach(incluir);
  };
  nos.filter(no => !no.chavePai || !chaves.has(no.chavePai)).forEach(incluir);
  return ordenados;
}

/** A seção escolhida e tudo o que está abaixo dela, sem as seções irmãs. */
export function comSubsecoes<T extends NoSecaoIa>(nos: T[], chave: string): T[] {
  const dentro = new Set<string>();
  return ordenarEmArvore(nos).filter(no => {
    if (no.chave !== chave && !(no.chavePai && dentro.has(no.chavePai))) return false;
    dentro.add(no.chave);
    return true;
  });
}

/** Caminho da seção, como "Exames › Do veículo". */
export function rotuloSecao(nos: NoSecaoIa[], chave: string): string {
  if (chave === ESCOPO_DOCUMENTO) return ROTULO_DOCUMENTO;
  const porChave = new Map(nos.map(no => [no.chave, no]));
  const caminho: string[] = [];
  const visitados = new Set<string>();
  for (let no = porChave.get(chave); no && !visitados.has(no.chave); no = porChave.get(no.chavePai ?? '')) {
    visitados.add(no.chave);
    caminho.unshift(normalizarTituloSecao(no.titulo));
  }
  return caminho.join(' › ');
}

/**
 * Pares recentes que acompanham a próxima pergunta. No laudo inteiro, todos servem; numa seção,
 * só os dela e das suas subseções. Respostas de outra condição de privacidade não são reenviadas.
 */
export function memoriaPertinente(
  mensagens: ChatMessage[],
  destino: string,
  nos: NoSecaoIa[],
  protegido: boolean,
): Array<{ pergunta: string; resposta: string }> {
  const dentro = new Set(comSubsecoes(nos, destino).map(no => no.chave));
  return mensagens.flatMap(mensagem => {
    const { estadoConsulta, perguntaConsulta, contexto } = mensagem;
    if (!estadoConsulta || estadoConsulta === 'conversa' || !perguntaConsulta || !contexto || Boolean(mensagem.protegido) !== protegido) return [];
    if (destino !== ESCOPO_DOCUMENTO && !dentro.has(contexto.chave)) return [];
    return [{ pergunta: perguntaConsulta, resposta: mensagem.content }];
  }).slice(-LIMITE_MEMORIA);
}

/**
 * Sinaliza contextos que sumiram e evidências cujo trecho mudou. Mensagens sem novidade mantêm a
 * identidade, e a lista só é trocada quando algo muda.
 */
export function marcarValidadeMensagens(
  mensagens: ChatMessage[],
  chaves: ReadonlySet<string>,
  textosDaSecao: (chave: string, protegido: boolean) => ReadonlySet<string>,
): ChatMessage[] {
  let mudou = false;
  const marcadas = mensagens.map(mensagem => {
    const indisponivel = Boolean(mensagem.contexto
      && mensagem.contexto.chave !== ESCOPO_DOCUMENTO && !chaves.has(mensagem.contexto.chave));
    const desatualizadas = (mensagem.evidencias ?? [])
      .filter(evidencia => !textosDaSecao(evidencia.secaoId, Boolean(mensagem.protegido)).has(evidencia.imagemId
        ? assinaturaFigura(evidencia.ancora, evidencia.imagemId, evidencia.texto)
        : evidencia.texto))
      .map(evidencia => evidencia.id);
    if (indisponivel === Boolean(mensagem.contextoIndisponivel)
      && desatualizadas.join('\n') === (mensagem.evidenciasDesatualizadas ?? []).join('\n')) return mensagem;
    mudou = true;
    return { ...mensagem, contextoIndisponivel: indisponivel, evidenciasDesatualizadas: desatualizadas };
  });
  return mudou ? marcadas : mensagens;
}

/** Compara pela identidade do objeto: mensagem alterada é sempre um objeto novo. */
export function diferencaMensagens<T extends { id: string }>(
  anteriores: ReadonlyMap<string, T>,
  atuais: T[],
): { alteradas: T[]; removidas: string[] } {
  const presentes = new Set(atuais.map(mensagem => mensagem.id));
  return {
    alteradas: atuais.filter(mensagem => anteriores.get(mensagem.id) !== mensagem),
    removidas: [...anteriores.keys()].filter(id => !presentes.has(id)),
  };
}
