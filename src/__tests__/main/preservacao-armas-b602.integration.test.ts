import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { app } from 'electron';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

interface ArmaTeste { id: string; tipo?: string; tipoPeca?: string; marca?: string }

describe('preservação do texto das armas B-602 ao sincronizar o laudo', () => {
  let diretorio: string;
  let sqlite: typeof import('../../main/database/sqlite');
  let laudos: typeof import('../../main/services/laudo.service')['laudoService'];
  let templateId = '';
  let sequencia = 0;
  let repId = '';

  const peca = ({ id, tipo = '104', tipoPeca = 'PISTOLA(S)', marca = 'TAURUS' }: ArmaTeste) => ({
    idLocal: id, origem: 'manual', alteradaLocalmente: false, tipoCodigo: tipo, tipoPeca,
    comuns: { quantidade: 1, identificacao: '', lacreEntrada: '', lacreSaida: '', observacao: '' },
    personalizados: { [`${tipo}:marca`]: marca }, extrasGdl: {},
  });
  const campos = (armas: ArmaTeste[]) => ({ b602: { pecas: armas.map(peca) } });
  const legadas = (quantidade: number) => ({
    b602: { armas_toggle: 'on', armas: Array.from({ length: quantidade }, () => ({ tipo: 'PISTOLA', quantidade: '1' })) },
  });

  const gravarRep = (dados: unknown) => sqlite.executeNonQuery(
    'UPDATE reps SET campos_especificos = ? WHERE id = ?', [JSON.stringify(dados), repId]);

  const criar = async (dados: unknown) => {
    await gravarRep(dados);
    return laudos.criarLaudoInicial({ rep_id: repId, perito_id: 'perito', template_id: templateId });
  };

  const ler = async (id: string) => {
    const laudo = await laudos.findById(id);
    if (!laudo) throw new Error('Laudo não encontrado');
    return new DOMParser().parseFromString(laudo.conteudo, 'text/html');
  };

  const gravar = (id: string, documento: Document) => sqlite.executeNonQuery(
    'UPDATE laudos SET conteudo = ? WHERE id = ?', [documento.body.innerHTML, id]);

  const titulos = (documento: Document) => Array.from(documento.querySelectorAll<HTMLElement>('[data-repeat-item="arma"]'));

  /** Elementos da arma, do seu título até o próximo. */
  const elementosDaArma = (documento: Document, chave: string) => {
    const titulo = titulos(documento).find(item => item.dataset.armaChave === chave);
    const elementos: Element[] = [];
    for (let no = titulo?.nextElementSibling; no && !no.matches('[data-repeat-item="arma"]'); no = no.nextElementSibling) elementos.push(no);
    return elementos;
  };
  const htmlDaArma = (documento: Document, chave: string) => elementosDaArma(documento, chave).map(item => item.outerHTML).join('\n');

  /** Escreve nos itens a, b e c e troca uma moldura por foto. */
  const editarArma = (documento: Document, chave: string) => {
    const elementos = elementosDaArma(documento, chave);
    const depoisDe = (rotulo: string) => elementos[elementos.findIndex(item => item.textContent?.startsWith(rotulo)) + 1];
    depoisDe('a)').insertAdjacentText('beforeend', ` Identificação de ${chave}.`);
    depoisDe('b)').innerHTML = `Características de ${chave}, com coronha rachada.`;
    elementos.find(item => item.matches('[data-bloco-pericial="funcionamento"]'))
      ?.insertAdjacentHTML('beforeend', `<p>Teste de tiro de ${chave}.</p>`);
    const figura = elementos.flatMap(item => Array.from(item.querySelectorAll('figure')))[0];
    figura.setAttribute('data-image-id', `foto-${chave}`);
    figura.removeAttribute('data-dummy');
  };

  const conferirArma = (documento: Document, chave: string, indice: number) => {
    const html = htmlDaArma(documento, chave);
    for (const trecho of [`Identificação de ${chave}`, `Características de ${chave}, com coronha rachada`, `Teste de tiro de ${chave}`, `data-image-id="foto-${chave}"`]) {
      expect(html).toContain(trecho);
    }
    expect(titulos(documento).find(item => item.dataset.armaChave === chave)?.dataset.armaIndice).toBe(String(indice));
    expect(new Set(html.match(/b602_arma_\w+?_/g))).toEqual(new Set([`b602_arma_${indice}_`]));
  };

  const editarTodas = async (id: string, chaves: string[]) => {
    const documento = await ler(id);
    chaves.forEach(chave => editarArma(documento, chave));
    await gravar(id, documento);
  };

  /** Os vínculos precisam ser os que o modelo geraria hoje, ou "Restaurar dados da REP" deixa de funcionar. */
  const conferirVinculos = async (id: string) => {
    const blocos = Array.from((await ler(id)).querySelectorAll<HTMLElement>('[data-bloco-pericial]'));
    expect(blocos.length).toBeGreaterThan(0);
    for (const bloco of blocos) {
      const original = await laudos.obterBlocoCondicionalOriginal(id, bloco.dataset.condOrigem || '');
      const referencia = new DOMParser().parseFromString(original, 'text/html').body.firstElementChild as HTMLElement;
      for (const atributo of ['data-cond-bloco', 'data-arma-chave', 'data-arma-indice', 'data-bloco-pericial']) {
        expect(bloco.getAttribute(atributo)).toBe(referencia.getAttribute(atributo));
      }
    }
  };

  beforeAll(async () => {
    diretorio = await fs.mkdtemp(path.join(os.tmpdir(), 'lawdo-armas-b602-'));
    vi.mocked(app.getPath).mockReturnValue(diretorio);
    vi.resetModules();
    const banco = await import('../../main/database/index');
    sqlite = await import('../../main/database/sqlite');
    await banco.setupDatabase();
    laudos = (await import('../../main/services/laudo.service')).laudoService;
    await sqlite.executeNonQuery("INSERT INTO users (id, nome, email, username, senha_hash) VALUES ('perito', 'Perito', 'perito@teste.local', 'perito', 'hash')");
    const [template] = await sqlite.executeQuery<{ id: string }>(
      "SELECT t.id FROM templates t JOIN secoes_template s ON s.template_id = t.id WHERE t.origem = 'integrado' AND s.repetir_para = 'armas' LIMIT 1");
    templateId = template.id;
  });

  beforeEach(async () => {
    repId = `rep-${++sequencia}`;
    await sqlite.executeNonQuery('INSERT INTO reps (id, numero, data_requisicao) VALUES (?, ?, ?)', [repId, repId, '2026-12-25']);
  });

  afterAll(async () => {
    await sqlite?.closeDatabase();
    if (diretorio) await fs.rm(diretorio, { recursive: true, force: true });
  });

  it('mantém textos e fotos quando a REP é salva sem mudança nas armas', async () => {
    const { id } = await criar(campos([{ id: 'a' }, { id: 'b' }]));
    await editarTodas(id, ['a', 'b']);
    await laudos.sincronizarSecoesCondicionais(id);
    const documento = await ler(id);
    conferirArma(documento, 'a', 1);
    conferirArma(documento, 'b', 2);
    await conferirVinculos(id);

    const primeira = (await laudos.findById(id))?.conteudo;
    await laudos.sincronizarSecoesCondicionais(id);
    expect((await laudos.findById(id))?.conteudo).toBe(primeira);
  });

  it('retira só a arma removida da REP e atualiza os vínculos da que ficou', async () => {
    const { id } = await criar(campos([{ id: 'a' }, { id: 'b' }]));
    await editarTodas(id, ['a', 'b']);
    await gravarRep(campos([{ id: 'b' }]));
    await laudos.sincronizarSecoesCondicionais(id);
    const documento = await ler(id);
    expect(titulos(documento)).toHaveLength(1);
    conferirArma(documento, 'b', 1);
    expect(documento.body.innerHTML).not.toContain('de a, com coronha');
    await conferirVinculos(id);
  });

  it('acompanha a nova ordem e usa o modelo na arma acrescentada', async () => {
    const { id } = await criar(campos([{ id: 'a' }, { id: 'b' }]));
    await editarTodas(id, ['a', 'b']);
    await gravarRep(campos([{ id: 'b' }, { id: 'c' }, { id: 'a' }]));
    await laudos.sincronizarSecoesCondicionais(id);
    const documento = await ler(id);
    expect(titulos(documento).map(item => item.dataset.armaChave)).toEqual(['b', 'c', 'a']);
    conferirArma(documento, 'b', 1);
    conferirArma(documento, 'a', 3);
    expect(htmlDaArma(documento, 'c')).toContain('b602_arma_2_marca');
    expect(htmlDaArma(documento, 'c')).not.toContain('coronha rachada');
    const molduras = Array.from(documento.querySelectorAll('figure[data-dummy="true"]')).map(item => item.getAttribute('data-image-id'));
    expect(new Set(molduras).size).toBe(molduras.length);
    await conferirVinculos(id);
  });

  it('mantém a citação de outra arma apontando para ela, e a deixa pendente se ela sair da REP', async () => {
    const { id } = await criar(campos([{ id: 'a' }, { id: 'b' }, { id: 'c' }]));
    const documento = await ler(id);
    elementosDaArma(documento, 'c')[1].insertAdjacentHTML('beforeend',
      ' <span class="placeholder-tag" data-placeholder="{{b602_arma_2_marca}}">{{b602_arma_2_marca}}</span>');
    await gravar(id, documento);
    await gravarRep(campos([{ id: 'c' }, { id: 'b' }]));
    await laudos.sincronizarSecoesCondicionais(id);
    expect(htmlDaArma(await ler(id), 'c')).toContain('{{b602_arma_2_marca}}');
    await gravarRep(campos([{ id: 'c' }, { id: 'd' }]));
    await laudos.sincronizarSecoesCondicionais(id);
    expect(htmlDaArma(await ler(id), 'c')).not.toContain('b602_arma_2_');
  });

  it('preserva bloco suprimido, texto fora das armas e título apagado', async () => {
    const { id } = await criar(campos([{ id: 'a' }, { id: 'b' }]));
    await editarTodas(id, ['a', 'b']);
    const documento = await ler(id);
    elementosDaArma(documento, 'b').find(item => item.matches('[data-bloco-pericial="coleta"]'))?.setAttribute('data-cond-suprimido', 'true');
    const grupo = documento.querySelector('[data-repeat-group="armas"]');
    grupo?.insertAdjacentHTML('afterbegin', '<p>Observação inicial.</p>');
    grupo?.insertAdjacentHTML('afterend', '<p>Observação final.</p>');
    titulos(documento)[1].remove();
    await gravar(id, documento);
    await laudos.sincronizarSecoesCondicionais(id);
    const conteudo = (await laudos.findById(id))?.conteudo || '';
    for (const trecho of ['Observação inicial.', 'Observação final.', 'Características de a,', 'Características de b,']) {
      expect(conteudo.split(trecho)).toHaveLength(2);
    }
    const resultado = await ler(id);
    expect(titulos(resultado)).toHaveLength(1);
    expect(resultado.querySelectorAll('[data-bloco-pericial="coleta"]')).toHaveLength(2);
    expect(resultado.querySelectorAll('[data-cond-suprimido="true"]')).toHaveLength(1);
  });

  it('associa pela posição a arma antiga sem chave, só com a mesma quantidade', async () => {
    const { id } = await criar(legadas(2));
    const documento = await ler(id);
    expect(titulos(documento)).toHaveLength(2);
    expect(documento.querySelector('[data-bloco-pericial]')).toBeNull();
    titulos(documento).forEach((titulo, indice) => {
      titulo.insertAdjacentHTML('afterend', `<p>Texto antigo ${indice + 1}.</p>`);
      if (indice === 0) titulo.removeAttribute('data-arma-chave');
    });
    await gravar(id, documento);

    await gravarRep(campos([{ id: 'nova-1' }, { id: 'nova-2' }]));
    await laudos.sincronizarSecoesCondicionais(id);
    const atualizado = await ler(id);
    expect(htmlDaArma(atualizado, 'nova-1')).toContain('Texto antigo 1.');
    expect(htmlDaArma(atualizado, 'nova-2')).toContain('Texto antigo 2.');
    // Os itens c e d, antes sem condição atendida, passam a existir.
    expect(atualizado.querySelectorAll('[data-bloco-pericial="funcionamento"]')).toHaveLength(2);
    expect(atualizado.querySelectorAll('[data-bloco-pericial="coleta"]')).toHaveLength(2);
    await conferirVinculos(id);
  });

  it('não atribui o texto de uma arma antiga sem chave a outra quando a quantidade muda', async () => {
    const { id } = await criar(legadas(2));
    const documento = await ler(id);
    titulos(documento)[0].insertAdjacentHTML('afterend', '<p>Texto da primeira.</p>');
    await gravar(id, documento);
    await gravarRep(legadas(1));
    await laudos.sincronizarSecoesCondicionais(id);
    expect((await laudos.findById(id))?.conteudo).not.toContain('Texto da primeira.');
  });
});
