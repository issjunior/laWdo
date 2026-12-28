import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { app } from 'electron';
import { describe, expect, it, vi } from 'vitest';

describe('imagem editada no laudo', () => {
  it('preserva a base, registra os ajustes e permite reabrir a derivada', async () => {
    const diretorio = await fs.mkdtemp(path.join(os.tmpdir(), 'lawdo-figura-editada-'));
    let fecharBanco: (() => Promise<void>) | undefined;
    try {
      vi.mocked(app.getPath).mockReturnValue(diretorio);
      vi.resetModules();
      const banco = await import('../../main/database/index.js');
      const sqlite = await import('../../main/database/sqlite.js');
      const imagens = await import('../../main/services/imagem-laudo.service.js');
      fecharBanco = sqlite.closeDatabase;
      await banco.setupDatabase();
      await sqlite.executeNonQuery("INSERT INTO users (id, nome, email, username, senha_hash) VALUES ('perito', 'Perito', 'perito@teste.local', 'perito', 'hash')");
      await sqlite.executeNonQuery("INSERT INTO reps (id, numero, data_requisicao) VALUES ('rep', '1/2026', '2026-01-01')");
      await sqlite.executeNonQuery("INSERT INTO laudos (id, rep_id, perito_id, template_id, conteudo) VALUES ('laudo', 'rep', 'perito', 'tpl-nao-definido', '<p></p>')");
      const base = await imagens.salvarImagemLaudo('laudo', {
        id: 'original', nomeArquivo: 'original.png', dataUri: 'data:image/png;base64,AAAA', legenda: 'Foto', origem: 'local', sequencia: 1,
      });
      const derivada = await imagens.salvarImagemLaudo('laudo', {
        id: 'editada', nomeArquivo: 'editada.png', dataUri: 'data:image/png;base64,AQEB', legenda: 'Foto', origem: 'local', sequencia: 1,
        imagemOrigemId: base.id, ajustesJson: JSON.stringify({ angulo: 90, espelharHorizontal: false, espelharVertical: false,
          corte: { x: 0, y: 0, largura: 100, altura: 100 },
          textos: [{ id: 'rotulo', conteudo: 'Amostra\n01', x: 50, y: 40, tamanho: 'medio', cor: 'branco' }] }),
      });
      expect(derivada.imagemOrigemId).toBe(base.id);
      const reaberta = await imagens.obterImagemLaudoPorId('laudo', derivada.id);
      expect(reaberta.dataUri).toBe('data:image/png;base64,AQEB');
      expect(reaberta.ajustesFigura).toEqual({ angulo: 90, espelharHorizontal: false, espelharVertical: false,
        corte: { x: 0, y: 0, largura: 100, altura: 100 },
        textos: [{ id: 'rotulo', conteudo: 'Amostra\n01', x: 50, y: 40, tamanho: 'medio', cor: 'branco' }] });
      await expect(imagens.salvarImagemLaudo('laudo', {
        id: 'invalida', nomeArquivo: 'invalida.png', dataUri: 'data:image/png;base64,AAAA', legenda: '', origem: 'local', sequencia: 2,
        ajustesJson: JSON.stringify({ ...reaberta.ajustesFigura, textos: [{ id: 'x', conteudo: 'Texto', x: 101, y: 0, tamanho: 'medio', cor: 'branco' }] }),
      })).rejects.toThrow('Ajustes da figura inválidos.');
      expect(await sqlite.executeQuery('SELECT id FROM imagens_laudo WHERE id = ?', ['invalida'])).toHaveLength(0);
      const completos = { ...reaberta.ajustesFigura, textos: [{ id: 'fora', conteudo: 'Fora do recorte', x: 130, y: -5, tamanho: 'medio', cor: 'branco', referencia: 'imagem' }],
        tom: { brilho: -20, nitidez: 40, cinza: true }, tratamentosAnteriores: ['sombras'], informarTratamento: false,
        marcacoes: [{ id: 'ponto', tipo: 'numero', pontos: [{ x: 40, y: 55 }], cor: 'vermelho', tamanho: 'medio', numero: 1 }] };
      const salvarCom = (id: string, ajustes: unknown) => imagens.salvarImagemLaudo('laudo', {
        id, nomeArquivo: `${id}.png`, dataUri: 'data:image/png;base64,AQID', legenda: '', origem: 'local', sequencia: 2, imagemOrigemId: base.id, ajustesJson: JSON.stringify(ajustes),
      });
      await salvarCom('completa', completos);
      expect((await imagens.obterImagemLaudoPorId('laudo', 'completa')).ajustesFigura).toEqual(completos);
      await expect(salvarCom('tom-invalido', { ...completos, tom: { brilho: 101 } })).rejects.toThrow('Ajustes da figura inválidos.');
      await expect(imagens.excluirImagemLaudo('laudo', base.id)).rejects.toThrow('base de uma figura editada');
      await sqlite.executeNonQuery("UPDATE laudos SET conteudo = ? WHERE id = 'laudo'", ['<figure data-image-id="editada"></figure>']);
      await expect(imagens.excluirImagemLaudo('laudo', derivada.id)).rejects.toThrow('laudo salvo');
      const [registro] = await sqlite.executeQuery<{ ajustes_json: string }>('SELECT ajustes_json FROM imagens_laudo WHERE id = ?', [derivada.id]);
      expect(JSON.parse(registro.ajustes_json)).toEqual(reaberta.ajustesFigura);
      await sqlite.executeNonQuery('UPDATE imagens_laudo SET ajustes_json = ? WHERE id = ?', ['{"angulo":90}', derivada.id]);
      expect((await imagens.obterImagemLaudoPorId('laudo', derivada.id)).ajustesFigura).toBeUndefined();
    } finally {
      await fecharBanco?.();
      await fs.rm(diretorio, { recursive: true, force: true });
    }
  });
});
