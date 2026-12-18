import { describe, expect, it } from 'vitest';
import {
  calcularOrcamentoEntradaIa,
  listarModelosIa,
  localizarModeloIa,
  obterModeloIa,
  obterModeloPadraoIa,
} from '@shared/catalogos/modelos-ia.catalogo';

describe('catálogo central de modelos de IA', () => {
  it('mantém modelos separados por provedor e aplica fallback seguro', () => {
    expect(listarModelosIa('groq').every(modelo => modelo.provedor === 'groq')).toBe(true);
    expect(obterModeloIa('gemini', 'modelo-inexistente')).toEqual(obterModeloPadraoIa('gemini'));
  });

  it('deriva um orçamento de entrada abaixo da janela disponível', () => {
    const modelo = obterModeloPadraoIa('gemini');
    const orcamento = calcularOrcamentoEntradaIa(modelo);

    expect(orcamento).toBeGreaterThan(0);
    expect(orcamento).toBeLessThan(modelo.janelaContextoCaracteres - modelo.reservaRespostaCaracteres);
  });

  it('concentra capacidades multimodais no próprio modelo', () => {
    const modelo = obterModeloIa('groq', 'qwen/qwen3.8-27b');

    expect(modelo.suportaVisao).toBe(true);
    expect(modelo.mimesImagem).toContain('image/jpeg');
    expect(modelo.limiteBytesImagem).toBeGreaterThan(0);
  });

  it.each([
    ['groq', 'llama-3.3-70b-versatile', 'openai/gpt-oss-120b'],
    ['groq', 'meta-llama/llama-4-scout-17b-16e-instruct', 'qwen/qwen3.8-27b'],
    ['groq', 'gemma2-9b-it', 'openai/gpt-oss-20b'],
    ['groq', 'mixtral-8x7b-32768', 'openai/gpt-oss-120b'],
    ['gemini', 'gemini-2.5-flash', 'gemini-3.5-flash-lite'],
    ['gemini', 'gemini-2.5-pro', 'gemini-3.8-flash'],
  ] as const)('%s: troca %s por %s', (provedor, antigo, novo) => {
    expect(localizarModeloIa(provedor, antigo)?.id).toBe(novo);
    expect(obterModeloIa(provedor, antigo).id).toBe(novo);
  });
});
