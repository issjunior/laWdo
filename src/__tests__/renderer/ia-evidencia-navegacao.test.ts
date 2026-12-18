import { describe, expect, it, vi } from 'vitest';
import { ATRIBUTO_DESTAQUE_EVIDENCIA, destacarEvidencia, localizarAlvoEvidencia } from '@/lib/ia-evidencia-navegacao';
import { serializarBlocosContextoIa } from '@/lib/ia-consulta-contexto';
import { prepararHtmlContextoIa } from '@/lib/ia-contexto';

const criarRaiz = (html: string): HTMLElement => {
  const raiz = document.createElement('div');
  raiz.innerHTML = html;
  return raiz;
};

describe('navegação de evidências da IA', () => {
  it('prioriza a âncora identificada', () => {
    const raiz = criarRaiz('<p>Introdução</p><table id="tabela-armas"><tbody><tr><td>Arma A</td></tr></tbody></table>');
    const alvo = localizarAlvoEvidencia(raiz, {
      id: 'secao-0:1', tipo: 'tabela', ordem: 0, secaoId: 'secao-0', secaoTitulo: 'Armas',
      titulo: 'Tabela', texto: 'Arma A', ancora: 'tabela-armas',
    });
    expect(alvo.id).toBe('tabela-armas');
  });

  it('conta os blocos como a consulta, ignorando o que só existe na tela', () => {
    const html = '<p data-placeholder-preview="true">Prévia</p><p>Mesmo texto</p><p>Outro</p><p>Mesmo texto</p>';
    const preparar = (origem: string) => prepararHtmlContextoIa(origem, {}, false);
    const [, , terceiro] = serializarBlocosContextoIa(preparar(html), 'secao-0', 'Exames');
    const raiz = criarRaiz(html);
    expect(localizarAlvoEvidencia(raiz, terceiro, preparar)).toBe(raiz.querySelectorAll('p')[3]);
  });

  it('usa a raiz quando o trecho não existe mais', () => {
    const raiz = criarRaiz('');
    const alvo = localizarAlvoEvidencia(raiz, {
      id: 'secao-0:1', tipo: 'paragrafo', ordem: 0, secaoId: 'secao-0', secaoTitulo: 'Exames',
      titulo: 'Exames', texto: 'Removido', ancora: 'secao-0-1',
    });
    expect(alvo).toBe(raiz);
  });

  it('destaca com atributo que não é salvo e o remove em seguida', () => {
    vi.useFakeTimers();
    const alvo = criarRaiz('<p>Texto</p>');
    alvo.scrollIntoView = vi.fn();
    destacarEvidencia(alvo);
    expect(alvo.hasAttribute(ATRIBUTO_DESTAQUE_EVIDENCIA)).toBe(true);
    expect(alvo.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });
    vi.advanceTimersByTime(2_000);
    expect(alvo.hasAttribute(ATRIBUTO_DESTAQUE_EVIDENCIA)).toBe(false);
    vi.useRealTimers();
  });
});
