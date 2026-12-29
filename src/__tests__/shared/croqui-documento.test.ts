import { describe, expect, it } from 'vitest';
import {
  ancorasDoTipo, interpretarCroqui, LIMITE_FAIXAS_ROTATORIA, LIMITE_FRAGMENTOS, LIMITE_OBJETOS_CROQUI, LIMITE_PONTOS_AREA, LIMITE_TEXTO_CROQUI,
  PERFIL_VIA_PADRAO, VERSAO_CROQUI,
} from '../../shared/croqui/documento';
import { ELEMENTOS_CROQUI, permiteCroqui, TIPOS_ELEMENTO } from '../../shared/croqui/catalogo';

const eixo = { inicio: { x: 0, y: 0 }, meio: { x: 500, y: 0 }, fim: { x: 1000, y: 0 } };
const secao = { posicao: 0, fim: 0, faixasEsquerda: 1, faixasDireita: 1, larguraFaixa: 140 };
const via = { id: 'via1', tipo: 'via', eixo, secoes: [secao] };
const automovel = { id: 'v1', tipo: 'automovel', x: 100, y: 100, rotacao: 0, comprimento: 220, largura: 100, cor: '#2563eb', rotulo: 'V1' };
const cota = {
  id: 'c1', tipo: 'cota', texto: '3,20 m',
  inicio: { tipo: 'ancora', objetoId: 'v1', ancora: 'roda-dianteira-direita' },
  fim: { tipo: 'livre', x: 400, y: 400 },
};
const documento = (extra: Record<string, unknown> = {}) => ({
  formato: 'lawdo-croqui', versao: VERSAO_CROQUI, id: 'doc-1', enquadramento: 'paisagem', objetos: [], ...extra,
});
const aceita = (valor: unknown) => interpretarCroqui(valor).ok;

describe('leitura do projeto de croqui', () => {
  it('distingue arquivo alheio, versão futura e conteúdo inválido', () => {
    for (const valor of [null, 'texto', {}, { formato: 'outro', versao: 1 }]) {
      expect(interpretarCroqui(valor)).toEqual({ ok: false, erro: expect.stringContaining('não é um projeto de croqui') });
    }
    expect(interpretarCroqui(documento({ versao: VERSAO_CROQUI + 1 }))).toEqual({ ok: false, erro: expect.stringContaining('versão mais recente') });
    expect(interpretarCroqui(documento({ enquadramento: 'quadrado' }))).toEqual({ ok: false, erro: expect.stringContaining('dados inválidos') });
  });

  it('completa projetos salvos antes do perfil da via e das transições', () => {
    const secaoAntiga = { posicao: 0, faixasEsquerda: 1, faixasDireita: 1, larguraFaixa: 140 };
    const leitura = interpretarCroqui(documento({ objetos: [{ ...via, secoes: [secaoAntiga] }] }));
    expect(leitura.ok && leitura.documento.objetos[0]).toMatchObject({ ...PERFIL_VIA_PADRAO, secoes: [{ fim: 0 }] });
  });

  it('abre projeto sem os campos opcionais novos com a mesma geometria', () => {
    const braco = { faixasEsquerda: 1, faixasDireita: 1, larguraFaixa: 140, comprimento: 600 };
    const cruzamento = { id: 'x1', tipo: 'cruzamento', x: 800, y: 600, bracos: [180, 0, 90].map(angulo => ({ angulo, ...braco })) };
    const objetos = [via, cruzamento, automovel, cota];
    const leitura = interpretarCroqui(documento({ objetos }));

    expect(leitura.ok && leitura.documento.objetos).toMatchObject(objetos);
    if (!leitura.ok) return;
    const [viaLida, cruzamentoLido, automovelLido, cotaLida] = leitura.documento.objetos;
    expect(viaLida).toMatchObject({ vegetacaoEsquerda: 0, vegetacaoDireita: 0 });
    expect(cruzamentoLido).toMatchObject({ bracos: [{ vegetacaoEsquerda: 0 }, { vegetacaoDireita: 0 }, {}] });
    for (const campo of ['vista', 'posicao', 'grupo', 'bloqueado']) expect(automovelLido).not.toHaveProperty(campo);
    expect(cotaLida).not.toHaveProperty('estilo');
  });

  it('descarta propriedades desconhecidas', () => {
    const leitura = interpretarCroqui(documento({ script: 'x', objetos: [{ ...automovel, url: 'https://exemplo.test' }] }));
    expect(leitura.ok && JSON.stringify(leitura.documento)).not.toMatch(/script|exemplo\.test/);
  });

  it('recusa identificadores repetidos ou fora do padrão', () => {
    expect(aceita(documento({ objetos: [automovel, automovel] }))).toBe(false);
    expect(aceita(documento({ objetos: [{ ...automovel, id: '../v1' }] }))).toBe(false);
  });

  it.each([
    ['coordenada infinita', { ...automovel, x: Number.POSITIVE_INFINITY }],
    ['coordenada não numérica', { ...automovel, y: Number.NaN }],
    ['dimensão nula', { ...automovel, comprimento: 0 }],
    ['cor que não é hexadecimal', { ...automovel, cor: 'url(x)' }],
    ['rótulo longo', { ...automovel, rotulo: 'x'.repeat(LIMITE_TEXTO_CROQUI + 1) }],
    ['área com dois cantos', { id: 'a', tipo: 'area', superficie: 'terra', pontos: [{ x: 0, y: 0 }, { x: 1, y: 1 }] }],
    ['área com cantos demais', { id: 'a', tipo: 'area', superficie: 'terra', pontos: Array.from({ length: LIMITE_PONTOS_AREA + 1 }, (_, x) => ({ x, y: 0 })) }],
    ['fragmentos demais', { id: 'd', tipo: 'detritos', rotulo: '', fragmentos: Array.from({ length: LIMITE_FRAGMENTOS + 1 }, () => ({ x: 0, y: 0, tamanho: 5, rotacao: 0 })) }],
    ['via sem faixas', { ...via, secoes: [{ ...secao, faixasEsquerda: 0, faixasDireita: 0 }] }],
  ])('recusa %s', (_caso, objeto) => {
    expect(aceita(documento({ objetos: [objeto] }))).toBe(false);
  });

  it('limita a quantidade de objetos', () => {
    const objetos = Array.from({ length: LIMITE_OBJETOS_CROQUI + 1 }, (_, i) => ({ ...automovel, id: `v${i}` }));
    expect(aceita(documento({ objetos }))).toBe(false);
  });

  it('exige transições em ordem, sem invadir a anterior', () => {
    const transicao = (posicao: number, fim: number) => ({ ...secao, faixasDireita: 2, posicao, fim });
    const com = (...secoes: unknown[]) => documento({ objetos: [{ ...via, secoes: [secao, ...secoes] }] });
    expect(aceita(com(transicao(0.2, 0.4), transicao(0.4, 0.6)))).toBe(true);
    expect(aceita(com(transicao(0.2, 0.4), transicao(0.3, 0.6)))).toBe(false);
    expect(aceita(com(transicao(0.5, 0.5)))).toBe(false);
    expect(aceita(documento({ objetos: [{ ...via, secoes: [{ ...secao, posicao: 0.1, fim: 0.2 }] }] }))).toBe(false);
  });

  it('só aceita anotação presa a um ponto que o objeto oferece', () => {
    expect(aceita(documento({ objetos: [automovel, cota] }))).toBe(true);
    expect(aceita(documento({ objetos: [cota] }))).toBe(false);
    expect(aceita(documento({ objetos: [automovel, { ...cota, inicio: { ...cota.inicio, ancora: 'porta' } }] }))).toBe(false);
  });

  it('só aceita pintura presa a via ou braço existente', () => {
    const pintura = (objetoId: string, braco: number | null) => ({
      id: 'p1', tipo: 'pintura', forma: 'seta', direcao: 'frente', x: 0, y: 0, rotacao: 0, comprimento: 220, largura: 70,
      vinculo: { objetoId, braco, posicao: 0.5, fim: 0.5, deslocamento: 70 },
    });
    const perfil = { faixasEsquerda: 1, faixasDireita: 1, larguraFaixa: 140, comprimento: 600 };
    const cruzamento = { id: 'x1', tipo: 'cruzamento', x: 800, y: 600, bracos: [180, 0, 90].map(angulo => ({ angulo, ...perfil })) };
    expect(aceita(documento({ objetos: [via, pintura('via1', null)] }))).toBe(true);
    expect(aceita(documento({ objetos: [cruzamento, pintura('x1', 2)] }))).toBe(true);
    expect(aceita(documento({ objetos: [cruzamento, pintura('x1', 3)] }))).toBe(false);
    expect(aceita(documento({ objetos: [cruzamento, pintura('x1', null)] }))).toBe(false);
    expect(aceita(documento({ objetos: [pintura('via1', null)] }))).toBe(false);
  });

  it('exige que o fundo aponte para uma imagem incorporada em formato permitido', () => {
    const recurso = { id: 'r1', mime: 'image/jpeg', dados: 'QUJD', largura: 100, altura: 100 };
    const fundo = {
      recursoId: 'r1', x: 0, y: 0, largura: 1600, altura: 1200, rotacao: 0, opacidade: 1, bloqueado: false, visivel: true,
      fonte: 'osm', consultadoEm: '2026-12-22', credito: 'c',
    };
    expect(aceita(documento({ recursos: [recurso], fundo }))).toBe(true);
    expect(aceita(documento({ fundo }))).toBe(false);
    expect(aceita(documento({ recursos: [{ ...recurso, mime: 'image/svg+xml' }], fundo }))).toBe(false);
    expect(aceita(documento({ recursos: [{ ...recurso, dados: 'https://exemplo.test/a.jpg' }], fundo }))).toBe(false);
  });
});

describe('catálogo do croqui', () => {
  it('define todos os tipos com pontos de vínculo', () => {
    for (const tipo of TIPOS_ELEMENTO) {
      expect(ELEMENTOS_CROQUI[tipo].nome).not.toBe('');
      expect(ancorasDoTipo(tipo)).toContain('centro');
    }
    expect(ancorasDoTipo('via')).toEqual([]);
  });

  it('oferece o croqui somente nos exames de trânsito', () => {
    for (const codigo of ['A410', 'A411', 'A460', 'A470', 'A480']) expect(permiteCroqui(codigo)).toBe(true);
    for (const codigo of ['B601', 'A400', '']) expect(permiteCroqui(codigo)).toBe(false);
  });
});

describe('versão mínima do projeto', () => {
  const versao = (...objetos: unknown[]) => {
    const leitura = interpretarCroqui(documento({ objetos }));
    return leitura.ok ? leitura.documento.versao : leitura.erro;
  };
  const braco = { faixasEsquerda: 1, faixasDireita: 1, larguraFaixa: 140, comprimento: 700 };
  const cruzamento = { id: 'x1', tipo: 'cruzamento', x: 800, y: 600, bracos: [180, 0, 90].map(angulo => ({ angulo, ...braco })) };
  const rotatoria = { raioIlha: 160, faixas: 1, larguraFaixa: 160 };
  const poste = { ...automovel, id: 'p1', tipo: 'poste' };
  const medicaoEm = (ancora: string) => ({ ...cota, id: 'c2', inicio: { tipo: 'ancora', objetoId: 'p1', ancora }, fim: { tipo: 'livre', x: 0, y: 0 } });

  it('continua em 1 com os recursos que as versões anteriores conhecem', () => {
    expect(versao()).toBe(1);
    expect(versao(via, cruzamento, automovel, poste, cota, medicaoEm('centro'))).toBe(1);
  });

  it('passa a 2 com objeto novo, vínculo na base ou rotatória', () => {
    expect(versao({ ...automovel, tipo: 'viatura' })).toBe(2);
    expect(versao(poste, medicaoEm('base'))).toBe(2);
    expect(versao({ ...cruzamento, rotatoria })).toBe(2);
  });

  it('conserva a rotatória e recusa medidas fora do limite', () => {
    const leitura = interpretarCroqui(documento({ objetos: [{ ...cruzamento, rotatoria }] }));
    expect(leitura.ok && leitura.documento.objetos[0]).toMatchObject({ rotatoria });
    expect(aceita(documento({ objetos: [{ ...cruzamento, rotatoria: { ...rotatoria, faixas: LIMITE_FAIXAS_ROTATORIA + 1 } }] }))).toBe(false);
    expect(aceita(documento({ objetos: [{ ...cruzamento, rotatoria: { ...rotatoria, raioIlha: 0 } }] }))).toBe(false);
  });
});
