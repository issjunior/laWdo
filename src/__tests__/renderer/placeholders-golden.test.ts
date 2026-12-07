import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildPlaceholderMapping, resolverPlaceholdersExportacao } from '@/lib/exportacao-placeholders';
import { buildPdfHeaderConfig } from '@/lib/pdf-header';
import { criarSessaoPlaceholders } from '@/lib/placeholders/sessao';
import { CABECALHO_LAUDO_PADRAO, FECHAMENTO_LAUDO_PADRAO } from '@shared/configuracoes/apresentacao-laudo';
import { laudoPadraoB601V3 } from '../../main/templates/integrados/b601/laudo-padrao-b601.v3';
import { laudoPadraoB601LocalNecropsiaV5 } from '../../main/templates/integrados/b601/laudo-padrao-b601-local-necropsia.v5';
import { laudoPadraoB602V12 } from '../../main/templates/integrados/b602/laudo-padrao-b602.v12';
import { laudoPadraoI801V2 } from '../../main/templates/integrados/i801/laudo-padrao-i801.v2';
import { CONTEXTOS_GOLDEN, PERITO_SESSAO } from '../fixtures/placeholders/reps';

const MODELOS: Record<string, Array<{ secoes: ReadonlyArray<{ conteudo: string }> }>> = {
  b601: [laudoPadraoB601V3, laudoPadraoB601LocalNecropsiaV5],
  b602: [laudoPadraoB602V12],
  'b602-muitas-pecas': [laudoPadraoB602V12],
  i801: [laudoPadraoI801V2],
};

// Chaves antigas que o mapa emitia e hoje resolvem por alias.
const CHAVES_ANTIGAS = [
  'rep_numero', 'rep_data_requisicao', 'rep_prazo', 'rep_tipo_solicitacao', 'rep_numero_documento', 'rep_data_documento',
  'rep_data_acionamento', 'rep_data_chegada', 'rep_data_saida', 'rep_observacoes',
  'rep.numero', 'rep.documento', 'rep.local', 'rep.data', 'rep.autoridade', 'rep.requisicao',
  'NUMERO_REP', 'NUMERO', 'LOCAL_FATO', 'AUTORIDADE', 'perito.nome', 'perito.cargo', 'perito.especialidade',
];

// Todas as chaves resolvidas pela fixture, como âncora e como texto solto.
function varredura(chaves: string[]): string {
  return [...chaves].sort().map(chave => (
    `<div data-chave="${chave}"><p><span data-placeholder="{{${chave}}}">{{${chave}}}</span></p><p>[{{${chave}}}]</p></div>`
  )).join('');
}

function legivel(html: string): string {
  return html
    .replace(/data:image\/[^"']+/g, 'data:image/omitida')
    .replace(/></g, '>\n<');
}

beforeEach(() => {
  // O sessionStorage dos testes é um mock: setItem não grava.
  vi.mocked(window.sessionStorage.getItem).mockReturnValue(JSON.stringify(PERITO_SESSAO));
});

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 6, 15, 12, 0, 0));
});

afterAll(() => {
  vi.useRealTimers();
});

describe('golden do HTML exportado', () => {
  it.each(Object.keys(MODELOS))('%s', async natureza => {
    const contexto = CONTEXTOS_GOLDEN[natureza];
    const modelos = MODELOS[natureza].flatMap(modelo => modelo.secoes.map(secao => secao.conteudo)).join('');
    const html = resolverPlaceholdersExportacao(modelos + varredura([...Object.keys(buildPlaceholderMapping(contexto)), ...CHAVES_ANTIGAS]), contexto);
    await expect(legivel(html)).toMatchFileSnapshot(`../fixtures/placeholders/golden-${natureza}.html`);
  }, 60000);
});

// Sob demanda: MEDIR_PLACEHOLDERS=1. Reproduz a sequência de resoluções da prévia e da exportação.
describe.runIf(process.env.MEDIR_PLACEHOLDERS)('tempo no B-602 com muitas peças', () => {
  it('registra a mediana de cinco execuções', async () => {
    vi.useRealTimers();
    const contexto = CONTEXTOS_GOLDEN['b602-muitas-pecas'];
    const corpo = laudoPadraoB602V12.secoes.map(secao => secao.conteudo).join('');
    const apresentacaoJson = { versao: 1, cabecalho: CABECALHO_LAUDO_PADRAO, fechamento: FECHAMENTO_LAUDO_PADRAO, perito: { perito_nome: 'Perita' } };
    const tempos: number[] = [];
    for (let execucao = 0; execucao < 5; execucao++) {
      const inicio = performance.now();
      const sessao = criarSessaoPlaceholders(contexto);
      const { fechamentoHtml } = await buildPdfHeaderConfig({ usarCopiaLaudo: true, apresentacaoJson, sessao, estrito: true });
      const html = sessao.aplicarEmHtml(corpo) + fechamentoHtml;
      tempos.push(performance.now() - inicio);
      expect(html).not.toBe('');
    }
    process.stdout.write(`MEDICAO mediana=${tempos.sort((a, b) => a - b)[2].toFixed(0)}ms\n`);
  }, 120000);
});
