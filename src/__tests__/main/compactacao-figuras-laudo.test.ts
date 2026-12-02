import { describe, expect, it, vi } from 'vitest';
import { compactarFigurasParaEditor, laudoService, validarReferenciasFigurasPersistiveis } from '../../main/services/laudo.service.js';
import { obterPreviaEditorImagemLaudo } from '../../main/services/imagem-laudo.service.js';
import { executeNonQuery, executeQuery, withTransaction } from '../../main/database/sqlite.js';

vi.mock('../../main/services/imagem-laudo.service.js', () => ({
  obterPreviaEditorImagemLaudo: vi.fn(),
}));
vi.mock('../../main/database/sqlite.js', () => ({
  executeNonQuery: vi.fn(),
  executeQuery: vi.fn(),
  withTransaction: vi.fn(async (acao: () => Promise<unknown>) => acao()),
}));

const obterPrevia = vi.mocked(obterPreviaEditorImagemLaudo);
const executarConsulta = vi.mocked(executeQuery);
const executarAlteracao = vi.mocked(executeNonQuery);
const executarTransacao = vi.mocked(withTransaction);
const fonte = `data:image/jpeg;base64,${'A'.repeat(100)}`;

describe('compactarFigurasParaEditor', () => {
  it('troca a imagem embutida por prévia e conserva figuras fictícias', async () => {
    obterPrevia.mockResolvedValue('data:image/jpeg;base64,cHJldmlh');
    const real = `<figure class="laudo-figure" data-image-id="foto-1"><img src="${fonte}"></figure>`;
    const ficticia = '<figure data-dummy="true"><img src="data:image/svg+xml;base64,PHN2Zz4="></figure>';

    const resultado = await compactarFigurasParaEditor('laudo-1', real + ficticia);

    expect(resultado).toContain('data-imagem-previa="true"');
    expect(resultado).toContain('data:image/jpeg;base64,cHJldmlh');
    expect(resultado).not.toContain(fonte);
    expect(resultado).toContain(ficticia);
    expect(obterPrevia).toHaveBeenCalledWith('laudo-1', 'foto-1');
  });

  it('preserva o conteúdo anterior quando a fonte local não existe', async () => {
    obterPrevia.mockRejectedValue(new Error('Arquivo indisponível'));
    const html = `<figure class="laudo-figure" data-image-id="foto-1"><img src="${fonte}"></figure>`;
    expect(await compactarFigurasParaEditor('laudo-1', html)).toBe(html);
  });

  it.each([
    ['sem identificador', '<figure class="laudo-figure"><img src="data:image/png;base64,AA=="></figure>'],
    ['sem elemento de imagem', '<figure class="laudo-figure" data-image-id="foto-1"><figcaption>Figura</figcaption></figure>'],
  ])('recusa salvar figura real %s', (_cenario, html) => {
    expect(() => validarReferenciasFigurasPersistiveis(html)).toThrow('figura na posição 1 possui uma referência incompleta');
  });

  it('recusa a gravação quando a exclusão do registro vence a fila transacional', async () => {
    executarConsulta.mockReset();
    executarAlteracao.mockReset();
    executarTransacao.mockClear();
    executarConsulta.mockResolvedValueOnce([]);
    const html = `<figure class="laudo-figure" data-image-id="foto-1"><img src="${fonte}"></figure>`;

    await expect(laudoService.updateConteudo('laudo-1', html)).rejects.toThrow(
      'imagem da figura na posição 1 não está mais disponível',
    );

    expect(executarTransacao).toHaveBeenCalledTimes(1);
    expect(executarAlteracao).not.toHaveBeenCalled();
  });
});
