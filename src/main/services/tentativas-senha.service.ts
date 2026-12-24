import fs from 'fs';
import path from 'path';
import { performance } from 'node:perf_hooks';
import { app } from 'electron';
import { z } from 'zod';
import { getLogger } from '../utils/logger.js';

const TENTATIVAS_IMEDIATAS = 3;
const INCREMENTO_ESPERA_MS = 10_000;
const ESPERA_MAXIMA_MS = 3 * 60_000;

export const MENSAGEM_ESPERA_SENHA = 'Muitas tentativas de senha. Aguarde para tentar novamente.';

const registroSchema = z.object({
  formato: z.literal(1),
  erros: z.number().int().nonnegative(),
  esperaAte: z.number().finite().nonnegative(),
});

export type ResultadoVerificacaoSenha<T> =
  | { situacao: 'correta'; valor: T }
  | { situacao: 'incorreta'; esperaMs: number }
  | { situacao: 'aguardando'; esperaMs: number };

interface Dependencias {
  obterCaminho: () => string;
  horaSistema: () => number;
  relogioInterno: () => number;
}

const dependenciasPadrao: Dependencias = {
  obterCaminho: () => path.join(app.getPath('userData'), 'tentativas-senha.json'),
  horaSistema: () => Date.now(),
  relogioInterno: () => performance.now(),
};

/** Espera antes da próxima tentativa, dado o número de erros seguidos até aqui. */
export function calcularEsperaSenha(erros: number): number {
  const tentativasComEspera = Math.max(0, erros + 1 - TENTATIVAS_IMEDIATAS);
  return Math.min(tentativasComEspera * INCREMENTO_ESPERA_MS, ESPERA_MAXIMA_MS);
}

/** Limite de tentativas da senha da conta local, comum a todas as telas. Nunca bloqueia a conta. */
export class TentativasSenhaService {
  private erros = 0;
  private fimEspera = 0;
  private carregado = false;
  private fila: Promise<unknown> = Promise.resolve();

  constructor(private readonly deps: Dependencias = dependenciasPadrao) {}

  /**
   * `comparar` devolve o valor da senha correta ou `null` quando ela não confere.
   * Exceções não contam como erro de senha. Execute aqui só a comparação: a fila é única.
   */
  verificar<T>(comparar: () => Promise<T | null>): Promise<ResultadoVerificacaoSenha<T>> {
    const execucao = this.fila.then(() => this.executar(comparar));
    this.fila = execucao.catch(() => undefined);
    return execucao;
  }

  private async executar<T>(comparar: () => Promise<T | null>): Promise<ResultadoVerificacaoSenha<T>> {
    this.carregar();
    const restante = this.obterRestante();
    if (restante > 0) return { situacao: 'aguardando', esperaMs: restante };

    const valor = await comparar();
    if (valor !== null) {
      if (this.erros > 0) this.registrar(0);
      return { situacao: 'correta', valor };
    }

    this.registrar(this.erros + 1);
    return { situacao: 'incorreta', esperaMs: this.obterRestante() };
  }

  private obterRestante(): number {
    return Math.max(0, Math.ceil(this.fimEspera - this.deps.relogioInterno()));
  }

  private registrar(erros: number): void {
    const esperaMs = calcularEsperaSenha(erros);
    this.erros = erros;
    this.fimEspera = this.deps.relogioInterno() + esperaMs;
    if (esperaMs > 0) getLogger('auth').warn('Espera aplicada após erros seguidos de senha', { erros, esperaMs });
    this.salvar(esperaMs);
  }

  private carregar(): void {
    if (this.carregado) return;
    this.carregado = true;
    try {
      const caminho = this.deps.obterCaminho();
      if (!fs.existsSync(caminho)) return;
      const registro = registroSchema.parse(JSON.parse(fs.readFileSync(caminho, 'utf8')));
      const gravado = registro.esperaAte - this.deps.horaSistema();
      const restante = Math.min(Math.max(0, gravado), calcularEsperaSenha(registro.erros));
      this.erros = registro.erros;
      this.fimEspera = this.deps.relogioInterno() + restante;
      // Relógio atrasado: regrava o prazo para que a espera não recomece a cada abertura.
      if (gravado > restante) this.salvar(restante);
    } catch (error) {
      getLogger('auth').warn('Registro de tentativas de senha ilegível; contagem reiniciada', {
        erro: error instanceof Error ? error.message : 'Erro inesperado',
      });
    }
  }

  private salvar(esperaMs: number): void {
    try {
      const caminho = this.deps.obterCaminho();
      const temporario = `${caminho}.parcial`;
      const registro = { formato: 1, erros: this.erros, esperaAte: this.deps.horaSistema() + esperaMs };
      fs.writeFileSync(temporario, JSON.stringify(registro), 'utf8');
      fs.renameSync(temporario, caminho);
    } catch (error) {
      getLogger('auth').warn('Não foi possível gravar as tentativas de senha; o limite segue em memória', {
        erro: error instanceof Error ? error.message : 'Erro inesperado',
      });
    }
  }
}

export const tentativasSenhaService = new TentativasSenhaService();
