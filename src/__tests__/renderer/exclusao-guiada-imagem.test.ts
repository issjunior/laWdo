import { describe, expect, it, vi } from 'vitest';

import { executarExclusaoGuiadaImagem } from '@/features/figuras/exclusao-guiada-imagem';

describe('exclusão guiada de imagem em uso', () => {
  it('remove todas as ocorrências e salva uma única vez', async () => {
    const ocorrencias = [
      { indice: 0, ocorrenciaId: 'ocorrencia-1' },
      { indice: 1, ocorrenciaId: 'ocorrencia-2' },
    ];
    const salvar = vi.fn().mockResolvedValue({ persistido: true, semPendencias: true });
    const restaurarCheckpoint = vi.fn();

    const resultado = await executarExclusaoGuiadaImagem({
      obterOcorrencias: () => ocorrencias.map((ocorrencia, indice) => ({ ...ocorrencia, indice })),
      removerOcorrencia: vi.fn().mockImplementation(async () => {
        ocorrencias.shift();
        return true;
      }),
      salvar,
      restaurarCheckpoint,
    });

    expect(ocorrencias).toHaveLength(0);
    expect(salvar).toHaveBeenCalledTimes(1);
    expect(restaurarCheckpoint).not.toHaveBeenCalled();
    expect(resultado).toEqual({ preservarNoPainel: true, salvoSemPendencias: true });
  });

  it('restaura o checkpoint quando a remoção não é persistida', async () => {
    const ocorrencias = [{ indice: 0, ocorrenciaId: 'ocorrencia-1' }];
    const restaurarCheckpoint = vi.fn();

    await expect(executarExclusaoGuiadaImagem({
      obterOcorrencias: () => ocorrencias.map((ocorrencia, indice) => ({ ...ocorrencia, indice })),
      removerOcorrencia: async () => {
        ocorrencias.shift();
        return true;
      },
      salvar: async () => ({ persistido: false, semPendencias: false }),
      restaurarCheckpoint,
    })).rejects.toThrow('conteúdo anterior foi restaurado');

    expect(restaurarCheckpoint).toHaveBeenCalledTimes(1);
  });

  it('não restaura conteúdo local depois que a remoção já foi persistida', async () => {
    const ocorrencias = [{ indice: 0 }];
    const restaurarCheckpoint = vi.fn();

    const resultado = await executarExclusaoGuiadaImagem({
      obterOcorrencias: () => ocorrencias.map((ocorrencia, indice) => ({ ...ocorrencia, indice })),
      removerOcorrencia: async () => {
        ocorrencias.shift();
        return true;
      },
      salvar: async () => ({ persistido: true, semPendencias: false }),
      restaurarCheckpoint,
    });

    expect(restaurarCheckpoint).not.toHaveBeenCalled();
    expect(resultado.salvoSemPendencias).toBe(false);
  });
});
