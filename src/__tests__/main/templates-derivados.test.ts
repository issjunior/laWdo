import { describe, expect, it } from 'vitest';
import { ajustarSecoesTemplate } from '../../main/templates/integrados/ajustar-secoes';
import { catalogoTemplatesIntegrados } from '../../main/templates/integrados/catalogo';
import type { DefinicaoTemplateIntegrado } from '../../main/templates/integrados/tipos';
import { validarTemplateIntegrado } from '../../main/templates/integrados/validar-template-integrado';
import { buildTabelaPecasI801 } from '../../shared/placeholders/tabelas';

const base: DefinicaoTemplateIntegrado = {
  ...catalogoTemplatesIntegrados[0],
  versao: 1,
  secoes: [
    { chave: 'exame', nome: 'DO EXAME', ordem: 0, conteudo: '<p>constatou se. Repetido. Repetido.</p>' },
    { chave: 'fim', nome: 'ENCERRAMENTO', ordem: 1, conteudo: '<p>Texto final</p>' },
  ],
};

describe('versões derivadas dos templates integrados', () => {
  it('troca somente o trecho indicado e não altera a versão anterior', () => {
    const original = JSON.stringify(base);
    const derivado = ajustarSecoesTemplate(base, 2, { exame: [['constatou se', 'constatou-se']] });
    expect(derivado.versao).toBe(2);
    expect(derivado.secoes[0].conteudo).toBe('<p>constatou-se. Repetido. Repetido.</p>');
    expect(derivado.secoes[1]).toEqual(base.secoes[1]);
    expect(JSON.stringify(base)).toBe(original);
  });

  it.each([
    ['ausente', { exame: [['não existe', 'novo']] }, /Trecho esperado uma vez/],
    ['repetido', { exame: [['Repetido', 'novo']] }, /Trecho esperado uma vez/],
    ['em seção desconhecida', { outra: [['Texto', 'novo']] }, /Seção outra não encontrada/],
  ] as const)('recusa trecho %s em vez de perder a correção', (_caso, trocas, mensagem) => {
    expect(() => ajustarSecoesTemplate(base, 2, trocas)).toThrow(mensagem);
  });

  it('mantém o catálogo ativo válido e com a coluna do ofício a preencher', () => {
    for (const template of catalogoTemplatesIntegrados) {
      expect(() => validarTemplateIntegrado(template)).not.toThrow();
      expect(template.secoes.map(secao => secao.conteudo).join('')).not.toMatch(/b60[12]_tabela_material_enc/);
    }
    const comOficio = catalogoTemplatesIntegrados.filter(template => /b60[12]_tabela_material_oficio/.test(JSON.stringify(template.secoes)));
    expect(comOficio.map(template => template.chave).sort()).toEqual(['laudo-padrao-b601', 'laudo-padrao-b602']);
  });

  it('numera a tabela de itens do I-801 para entrar na sequência do laudo', () => {
    expect(buildTabelaPecasI801([{ tipoPeca: 'AUTOMÓVEL' }])).toContain('TABELA 1 – ITENS EXAMINADOS');
  });
});
