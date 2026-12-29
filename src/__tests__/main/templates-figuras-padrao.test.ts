import { describe, expect, it } from 'vitest';
import { URL_FIGURA_DUMMY } from '../../shared/figura/html';
import { laudoPadraoB601V2 } from '../../main/templates/integrados/b601/laudo-padrao-b601.v2';
import { laudoPadraoB601V3 } from '../../main/templates/integrados/b601/laudo-padrao-b601.v3';
import { laudoPadraoB601V4 } from '../../main/templates/integrados/b601/laudo-padrao-b601.v4';
import { laudoPadraoB601LocalNecropsiaV4 } from '../../main/templates/integrados/b601/laudo-padrao-b601-local-necropsia.v4';
import { laudoPadraoB601LocalNecropsiaV5 } from '../../main/templates/integrados/b601/laudo-padrao-b601-local-necropsia.v5';
import { laudoPadraoB602V11 } from '../../main/templates/integrados/b602/laudo-padrao-b602.v11';
import { laudoPadraoB602V12 } from '../../main/templates/integrados/b602/laudo-padrao-b602.v12';
import { padronizarFigurasTemplate } from '../../main/templates/integrados/padronizar-figuras';
import { validarTemplateIntegrado } from '../../main/templates/integrados/validar-template-integrado';
import { ESTILOS_TABELAS_PLACEHOLDER_PDF } from '../../main/services/pdf-tabelas';

describe('padrão das figuras nos novos templates', () => {
  it('codifica cores válidas e o desenho de referência B-602', () => {
    const svg = atob(URL_FIGURA_DUMMY.split(',')[1]);
    expect(svg).toContain('viewBox="0 0 600 400"');
    expect(svg).toContain('fill="#3a3a3a"');
    expect(svg).toContain('<circle');
    expect(svg).toContain('<polyline');
    expect(svg).toContain('INSERIR IMAGEM');
    expect(svg).toContain('Clique para substituir');
    expect(svg).not.toContain('%23');
  });

  it.each([
    { anterior: laudoPadraoB601V2, versao: 3, publicado: laudoPadraoB601V3 },
    { anterior: laudoPadraoB602V11, versao: 12, publicado: laudoPadraoB602V12 },
  ])('publica $anterior.chave v$versao preservando a versão anterior', ({ anterior, versao, publicado: atual }) => {
    const original = JSON.stringify(anterior);
    expect(atual.versao).toBe(versao);
    expect(() => validarTemplateIntegrado(atual)).not.toThrow();
    expect(atual).toEqual(padronizarFigurasTemplate(anterior, versao));
    let quantidade = 0;
    atual.secoes.forEach((secao, indice) => {
      const previa = new DOMParser().parseFromString(anterior.secoes[indice].conteudo, 'text/html');
      const documento = new DOMParser().parseFromString(secao.conteudo, 'text/html');
      const figuras = documento.querySelectorAll('figure[data-dummy="true"]');
      quantidade += figuras.length;
      expect(figuras.length).toBe(previa.querySelectorAll('figure[data-dummy="true"]').length);
      expect(documento.body.textContent).toBe(previa.body.textContent);
      figuras.forEach(figura => {
        expect(figura.querySelector('img')?.getAttribute('src')).toBe(URL_FIGURA_DUMMY);
        expect(figura.querySelector<HTMLImageElement>('img')?.style.borderWidth).toBe('1px');
        const tabela = figura.closest('table')!;
        expect(tabela.getAttribute('border')).toBe('0');
        expect(tabela.style.borderWidth).toBe('0px');
        tabela.querySelectorAll<HTMLElement>('td, th').forEach(celula => expect(celula.style.borderWidth).toBe('0px'));
      });
      previa.querySelectorAll('table').forEach((tabela, indiceTabela) => {
        if (!tabela.querySelector('[data-dummy="true"]')) {
          expect(documento.querySelectorAll('table')[indiceTabela].outerHTML).toBe(tabela.outerHTML);
        }
      });
    });
    expect(quantidade).toBeGreaterThan(0);
    expect(JSON.stringify(anterior)).toBe(original);
  });

  it('retira só o título e o código do preâmbulo no B-601 v4, que já vêm do cabeçalho', () => {
    const atual = laudoPadraoB601V4;
    expect(atual.versao).toBe(4);
    expect(() => validarTemplateIntegrado(atual)).not.toThrow();
    atual.secoes.forEach((secao, indice) => {
      const anterior = laudoPadraoB601V3.secoes[indice];
      if (secao.chave !== 'preambulo') { expect(secao).toEqual(anterior); return; }
      expect(secao.conteudo).not.toMatch(/LAUDO DE PERÍCIA CRIMINAL|Código: B-601/);
      expect(secao.conteudo.length).toBeGreaterThan(100);
      expect(anterior.conteudo.endsWith(secao.conteudo)).toBe(true);
    });
  });

  it('remove a moldura vazia da primeira figura apenas na versão 5 Local com Necropsia', () => {
    const anterior = JSON.stringify(laudoPadraoB601LocalNecropsiaV4);
    const atual = laudoPadraoB601LocalNecropsiaV5;
    expect(atual.versao).toBe(5);
    expect(() => validarTemplateIntegrado(atual)).not.toThrow();
    expect(JSON.stringify(laudoPadraoB601LocalNecropsiaV4)).toBe(anterior);
    const secaoAnterior = laudoPadraoB601LocalNecropsiaV4.secoes.find(secao => secao.chave === 'material-apresentado')!;
    const secaoAtual = atual.secoes.find(secao => secao.chave === 'material-apresentado')!;
    const previa = new DOMParser().parseFromString(secaoAnterior.conteudo, 'text/html');
    const documento = new DOMParser().parseFromString(secaoAtual.conteudo, 'text/html');
    expect(previa.querySelectorAll('figure.laudo-figure')).toHaveLength(3);
    expect(documento.querySelectorAll('figure.laudo-figure')).toHaveLength(2);
    expect(documento.querySelector('[data-image-id="dummy-b601-local-necropsia-material-apresentado-1"]')).toBeNull();
    expect(documento.querySelectorAll('figure.laudo-figure > img')).toHaveLength(2);
    expect(documento.querySelectorAll('figure.laudo-figure > figcaption')).toHaveLength(2);
    expect(documento.body.textContent?.replace(/\s+/g, ' ').trim())
      .toBe(previa.body.textContent?.replace(/\s+/g, ' ').trim());
    expect(atual.secoes.filter(secao => secao.chave !== 'material-apresentado'))
      .toEqual(laudoPadraoB601LocalNecropsiaV4.secoes.filter(secao => secao.chave !== 'material-apresentado'));
  });

  it('respeita borda zero na saída e mantém bordas explícitas por célula', () => {
    const estilo = document.createElement('style');
    estilo.textContent = `table td, table th { border:1px solid #ddd } ${ESTILOS_TABELAS_PLACEHOLDER_PDF}`;
    document.head.append(estilo);
    document.body.innerHTML = '<table border="0"><thead><tr><th>Título</th></tr></thead><tbody><tr><td>Foto</td><td style="border:2px solid red">Borda escolhida</td></tr></tbody></table><table><tbody><tr><td>Dados</td></tr></tbody></table><table data-layout-pares-figuras="true"><tbody><tr><td>Foto</td><td>Foto</td></tr></tbody></table><table data-tabela-sem-borda="true"><tbody><tr><td>Foto</td></tr></tbody></table><table style="border-width:0px"><tbody><tr><td>Foto</td></tr></tbody></table>';
    const celulas = document.querySelectorAll('th, td');
    try {
      expect(getComputedStyle(celulas[0]).borderTopWidth).toBe('0px');
      expect(getComputedStyle(celulas[1]).borderTopWidth).toBe('0px');
      expect(getComputedStyle(celulas[2]).borderTopWidth).toBe('2px');
      expect(getComputedStyle(celulas[3]).borderTopWidth).toBe('1px');
      expect(getComputedStyle(celulas[4]).borderTopWidth).toBe('0px');
      expect(getComputedStyle(celulas[5]).borderTopWidth).toBe('0px');
      expect(getComputedStyle(celulas[6]).borderTopWidth).toBe('0px');
      expect(getComputedStyle(celulas[7]).borderTopWidth).toBe('0px');
    } finally {
      estilo.remove();
      document.body.innerHTML = '';
    }
  });
});
