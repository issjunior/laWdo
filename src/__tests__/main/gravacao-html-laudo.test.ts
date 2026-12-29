import { describe, expect, it } from 'vitest';
import { preservarArmasB602 } from '../../main/services/b602-secoes.service';
import { blocosDeHtml } from '../../main/services/importacao/estrutura';
import { prepararHtmlParaPdf } from '../../main/services/pdf-paginacao';
import { vincularBlocosCondicionais } from '../../main/services/secao-builder.service';

// Protege o formato gravado nos laudos. Se falhar após atualizar htmlparser2, domutils
// ou dom-serializer, avalie os laudos já salvos antes de mudar o valor esperado.
const DIGITADO = 'Perícia nº 1ª – “ação” R$ 10,00 a &lt; b &amp; c';
const ENTIDADES = 'Per&iacute;cia n&ordm; 1&#170; &ndash; &ldquo;a&ccedil;&atilde;o&rdquo; R&#x24; 10,00 a &lt; b &amp; c';
const NUMERICO = 'Per&#xed;cia n&#xba; 1&#xaa; &#x2013; &#x201c;a&#xe7;&#xe3;o&#x201d; R$ 10,00 a &lt; b &amp; c';

describe('formato de gravação do HTML do laudo', () => {
  it.each([
    ['caracteres digitados', DIGITADO],
    ['entidades nomeadas e numéricas', ENTIDADES],
    ['texto já gravado', NUMERICO],
  ])('mantém acentos em hexadecimal e o cifrão literal a partir de %s', (_origem, conteudo) => {
    expect(vincularBlocosCondicionais(`<p>${conteudo}</p>`, 'secao')).toBe(`<p>${NUMERICO}</p>`);
    expect(prepararHtmlParaPdf(`<p>${conteudo}</p>`)).toContain(`<p>${NUMERICO}</p>`);

    const [bloco] = blocosDeHtml(`<p>${conteudo}</p>`);
    expect(bloco.html).toContain(`>${NUMERICO}</p>`);
  });

  it('mantém o mesmo formato nos atributos', () => {
    expect(vincularBlocosCondicionais('<img alt="Projétil &quot;A&quot; R$ 5 &amp; nº 2">', 'secao'))
      .toBe('<img alt="Proj&#xe9;til &quot;A&quot; R$ 5 &amp; n&#xba; 2">');
  });

  it('grava acentos e cifrão literais no texto preservado das armas do B-602', () => {
    const arma = (texto: string) => '<div data-repeat-group="armas">'
      + '<h3 data-repeat-item="arma" data-arma-chave="arma-a" data-arma-indice="1">Arma 1</h3>'
      + `<p>${texto}</p></div>`;
    const resultado = preservarArmasB602(arma('Texto do modelo'), arma(ENTIDADES));

    expect(resultado).toContain(`<p>${DIGITADO}</p>`);
    expect(preservarArmasB602(arma('Texto do modelo'), resultado)).toBe(resultado);
  });
});
