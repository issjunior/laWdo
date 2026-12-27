import type { DefinicaoTemplateIntegrado } from './tipos.js';

type Troca = readonly [trecho: string, novo: string];

export function marcador(chave: string): string {
  return `<span class="placeholder-tag" contenteditable="false" data-placeholder="{{${chave}}}">{{${chave}}}</span>`;
}

/** Deriva uma versão trocando trechos por seção. Trecho ausente ou repetido é erro, para a troca nunca falhar em silêncio. */
export function ajustarSecoesTemplate(
  template: DefinicaoTemplateIntegrado,
  versao: number,
  trocas: Readonly<Record<string, readonly Troca[]>>,
): DefinicaoTemplateIntegrado {
  for (const chave of Object.keys(trocas)) {
    if (!template.secoes.some(secao => secao.chave === chave)) throw new Error(`Seção ${chave} não encontrada em ${template.chave}`);
  }
  return {
    ...template,
    versao,
    secoes: template.secoes.map(secao => ({
      ...secao,
      conteudo: (trocas[secao.chave] ?? []).reduce((conteudo, [trecho, novo]) => {
        const partes = conteudo.split(trecho);
        if (partes.length !== 2) throw new Error(`Trecho esperado uma vez em ${template.chave}/${secao.chave}: ${trecho}`);
        return partes.join(novo);
      }, secao.conteudo),
    })),
  };
}
