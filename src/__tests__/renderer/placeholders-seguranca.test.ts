import { describe, expect, it } from 'vitest';
import { construirMapaPlaceholdersResolvidos, resolverPlaceholdersExportacao, type ExportacaoContext } from '@/lib/exportacao-placeholders';
import { resolverHtmlContextoIa, resolverTextoContextoIa } from '@/lib/ia-contexto';
import { buildHeaderTemplate } from '@/lib/pdf-header';

const ancora = (chave: string) => `<span data-placeholder="{{${chave}}}">{{${chave}}}</span>`;
const documento = (html: string) => new DOMParser().parseFromString(html, 'text/html');
const resolver = (html: string, ctx: ExportacaoContext) => documento(resolverPlaceholdersExportacao(html, ctx)).body;

const PERIGOSOS = [
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  '<table><tr><td>x</td></tr></table>',
  "$& $1 $' $$",
  'A < B & "C"',
  '{{numero_rep}}',
];

describe('valores de texto saem literais', () => {
  it.each(PERIGOSOS)('campo da REP com %s', valor => {
    const ctx = { repData: { numero: '100/2026', observacoes: valor } };
    for (const fonte of [ancora('observacoes_rep'), '{{observacoes_rep}}']) {
      const corpo = resolver(`<p>${fonte}</p>`, ctx);
      expect(corpo.textContent).toBe(valor);
      expect(corpo.querySelector('script, img, table')).toBeNull();
      expect(resolverTextoContextoIa(`<p>${fonte}</p>`, construirMapaPlaceholdersResolvidos(ctx))).toBe(valor);
      expect(documento(resolverHtmlContextoIa(`<p>${fonte}</p>`, construirMapaPlaceholdersResolvidos(ctx))).body.textContent).toBe(valor);
    }
  });

  it('escapa as células de texto das tabelas B-602 e I-801', () => {
    const valor = '<img src=x onerror=alert(1)>';
    const ctx = { repData: { campos_especificos: JSON.stringify({
      b602: { envolvidos: [valor], numero_bo: valor, local: { bairro: valor }, armas: [{ marca: valor }], estojos: [{ marca: valor }] },
      i801: { pecas: [{ tipoPeca: valor, comuns: { identificacao: valor }, personalizados: {} }] },
    }) } };
    const corpo = resolver('{{b602_tabela_dados_investigacao}}{{b602_tabela_armas}}{{b602_tabela_estojos}}{{i801_tabela_pecas}}', ctx);
    // A tabela larga de armas é dividida em grupos de colunas.
    expect(corpo.querySelectorAll('table').length).toBeGreaterThanOrEqual(4);
    expect(corpo.querySelector('img')).toBeNull();
    // Investigação (3), armas (1), estojos (1) e I-801 (2).
    expect(corpo.textContent!.split(valor).length - 1).toBeGreaterThanOrEqual(7);
  });
});

describe('personalizados', () => {
  const contexto = (placeholdersPersonalizados: Array<{ chave: string; valor: string }>) => ({
    repData: { numero: '100/2026', observacoes: '{{numero_rep}}' }, placeholdersPersonalizados,
  });

  it('tratam o próprio valor como texto, inclusive em chave reservada a tabela', () => {
    const corpo = resolver('<p>{{meu}}</p><p>{{i801_tabela_pecas}}</p>', contexto([
      { chave: 'meu', valor: '<b>teste</b>' }, { chave: 'i801_tabela_pecas', valor: '<img src=x>' },
    ]));
    expect(corpo.querySelector('b, img')).toBeNull();
    expect(corpo.textContent).toBe('<b>teste</b><img src=x>');
  });

  it('resolvem referências do modelo sem varrer os valores inseridos', () => {
    const corpo = resolver('<p>{{modelo}}</p>', contexto([{ chave: 'modelo', valor: 'REP {{numero_rep}}: {{observacoes_rep}}' }]));
    expect(corpo.textContent).toBe('REP 100/2026: {{numero_rep}}');
  });

  it('transformam ciclo em campo pendente', () => {
    const corpo = resolver('<p>{{a}}</p>', contexto([{ chave: 'a', valor: 'x {{b}}' }, { chave: 'b', valor: 'y {{a}}' }]));
    expect(corpo.textContent).toBe('x y XXX');
    expect(corpo.querySelectorAll('.campo-reservado')).toHaveLength(1);
  });

  it('continuam resolvendo chave antiga fora do padrão de criação', () => {
    const corpo = resolver(`<p>${ancora('Observação Final')} {{observação final}}</p>`, contexto([{ chave: 'Observação Final', valor: 'ok' }]));
    expect(corpo.textContent).toBe('ok ok');
  });
});

describe('gramática das referências', () => {
  const ctx = { repData: { numero: '100/2026' } };

  it('resolve espaços e maiúsculas igualmente na exportação e na IA', () => {
    const fonte = '<p>{{ numero_rep }} {{Numero_Rep}}</p>';
    expect(resolver(fonte, ctx).textContent).toBe('100/2026 100/2026');
    expect(resolverTextoContextoIa(fonte, construirMapaPlaceholdersResolvidos(ctx))).toBe('100/2026 100/2026');
  });

  it('mantém literais a chave desconhecida solta e os contadores de página', () => {
    const corpo = resolver(`<p>{{nao_existe}} {{pagina}}/${ancora('totalPaginas')} ${ancora('nao_existe')}</p>`, ctx);
    expect(corpo.textContent).toBe('{{nao_existe}} {{pagina}}/{{totalPaginas}} XXX');
  });

  it('entrega os contadores ao Chromium e não varre valores no cabeçalho', () => {
    const { html } = buildHeaderTemplate('<p>{{numero_rep}} {{pagina}}/{{totalPaginas}}</p>', {
      numero_rep: '{{pagina}} $&', pagina: 'ignorado',
    });
    expect(html).toContain('{{pagina}} $& <span class="pageNumber"></span>/<span class="totalPages"></span>');
  });
});
