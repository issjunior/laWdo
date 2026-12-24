import fs from 'fs';
import path from 'path';
import { X509Certificate } from 'node:crypto';
import { app } from 'electron';
import { z } from 'zod';
import type { CertificadoGdl, CertificadoPendenteGdl } from '../../shared/gdl/conexao.js';
import { CODIGO_CERTIFICADO_ALTERADO } from './gdl-minhas-reps-erro.service.js';
import { getLogger } from '../utils/logger.js';

const HOST_GDL_PRODUCAO = 'www.gdl.sesp.parana';
const MENSAGEM_CERTIFICADO_ALTERADO = 'O certificado do GDL mudou. O acesso está pausado e suas credenciais não foram enviadas ao novo servidor. Confira o certificado para continuar.';

// Códigos do Chromium (net_error_list.h). O -202 tem precedência e encobre nome errado e vencimento.
const CERTIFICADO_ACEITO = 0;
const CERTIFICADO_NOME_DIVERGENTE = -200;
const CERTIFICADO_VENCIDO = -201;
const CERTIFICADO_AUTORIDADE_DESCONHECIDA = -202;

const certificadoSchema = z.object({
  host: z.string().min(1),
  impressaoDigital: z.string().min(1),
  emissor: z.string(),
  validoAte: z.string().datetime(),
  registradoEm: z.string(),
});

const registroSchema = z.object({
  formato: z.literal(1),
  // Só entra aqui o que foi aceito no primeiro acesso ou confirmado pelo usuário.
  confirmados: z.array(certificadoSchema),
});

type CertificadoRegistrado = z.infer<typeof certificadoSchema>;
type RegistroCertificados = z.infer<typeof registroSchema>;
type EstadoRegistro = RegistroCertificados | 'ausente' | 'corrompido';

export interface CertificadoApresentado {
  codigo: number;
  nomeConfere: boolean;
  vencido: boolean;
  impressaoDigital: string;
}

export type DecisaoCertificadoGdl =
  | { acao: 'aceitar'; motivo: 'confiavel' | 'primeiro_acesso' | 'memorizado' | 'memorizado_vencido' }
  | { acao: 'confirmar'; motivo: 'diferente' | 'registro_corrompido' }
  | { acao: 'recusar'; motivo: 'nome_divergente' | 'recusado_pelo_sistema'; codigo: number };

export interface RequisicaoCertificado {
  hostname: string;
  errorCode: number;
  verificationResult: string;
  certificate: { data: string; issuerName: string; fingerprint: string; validExpiry: number };
}

interface Dependencias {
  obterCaminho: () => string;
  agora: () => number;
}

const dependenciasPadrao: Dependencias = {
  obterCaminho: () => path.join(app.getPath('userData'), 'gdl', 'certificados.json'),
  agora: () => Date.now(),
};

export function decidirCertificadoGdl(certificado: CertificadoApresentado, registro: EstadoRegistro): DecisaoCertificadoGdl {
  const { codigo, nomeConfere, vencido, impressaoDigital } = certificado;
  if (codigo === CERTIFICADO_ACEITO) return { acao: 'aceitar', motivo: 'confiavel' };
  if (codigo !== CERTIFICADO_AUTORIDADE_DESCONHECIDA && codigo !== CERTIFICADO_VENCIDO) {
    return { acao: 'recusar', motivo: 'recusado_pelo_sistema', codigo };
  }
  if (!nomeConfere) return { acao: 'recusar', motivo: 'nome_divergente', codigo: CERTIFICADO_NOME_DIVERGENTE };

  const memorizado = typeof registro === 'object'
    && registro.confirmados.some(item => item.host === HOST_GDL_PRODUCAO && item.impressaoDigital === impressaoDigital);
  if (memorizado) return { acao: 'aceitar', motivo: vencido ? 'memorizado_vencido' : 'memorizado' };
  // Autoridade confiável e certificado vencido: só vale para quem já era conhecido.
  if (codigo === CERTIFICADO_VENCIDO) return { acao: 'recusar', motivo: 'recusado_pelo_sistema', codigo };
  if (registro === 'ausente') return { acao: 'aceitar', motivo: 'primeiro_acesso' };
  return { acao: 'confirmar', motivo: registro === 'corrompido' ? 'registro_corrompido' : 'diferente' };
}

/** Reconhece o servidor do GDL de Produção, cujo certificado não é confiável para o Windows. */
export class GdlCertificadoService {
  private registro?: EstadoRegistro;
  private pendente?: { certificado: CertificadoRegistrado; anterior?: CertificadoRegistrado };
  private readonly avisados = new Set<string>();
  private readonly ouvintes = new Set<() => void>();

  constructor(private readonly deps: Dependencias = dependenciasPadrao) {}

  /** Devolve o código esperado por `setCertificateVerifyProc`: 0 aceita; os demais recusam. */
  verificar(requisicao: RequisicaoCertificado): number {
    if (requisicao.hostname !== HOST_GDL_PRODUCAO || requisicao.errorCode === CERTIFICADO_ACEITO) return requisicao.errorCode;

    const { certificate } = requisicao;
    const registro = this.carregar();
    const decisao = decidirCertificadoGdl({
      codigo: requisicao.errorCode,
      nomeConfere: this.nomeConfere(certificate.data),
      vencido: certificate.validExpiry * 1000 < this.deps.agora(),
      impressaoDigital: certificate.fingerprint,
    }, registro);

    if (decisao.acao === 'recusar') {
      this.avisar('Certificado do GDL recusado; nenhuma credencial foi enviada.', decisao.motivo, requisicao);
      return decisao.codigo;
    }
    if (decisao.acao === 'confirmar') {
      this.pausar(decisao.motivo, requisicao, registro);
      return requisicao.errorCode;
    }

    if (decisao.motivo === 'primeiro_acesso') {
      this.salvar({ formato: 1, confirmados: [this.descrever(requisicao)] });
      this.avisar('Certificado do GDL memorizado no primeiro acesso.', decisao.motivo, requisicao);
    } else if (decisao.motivo === 'memorizado_vencido') {
      this.avisar('Certificado do GDL vencido, porém igual ao memorizado; acesso mantido.', decisao.motivo, requisicao);
    }
    return CERTIFICADO_ACEITO;
  }

  observar(ouvinte: () => void): () => void {
    this.ouvintes.add(ouvinte);
    return () => { this.ouvintes.delete(ouvinte); };
  }

  obterPendente(): CertificadoPendenteGdl | null {
    if (!this.pendente) return null;
    const { certificado, anterior } = this.pendente;
    return { atual: this.apresentar(certificado), anterior: anterior ? this.apresentar(anterior) : null };
  }

  /** Só confirma o certificado que o usuário viu: devolve `false` se o pendente já for outro. */
  confirmar(impressaoDigital: string): boolean {
    if (this.pendente?.certificado.impressaoDigital !== impressaoDigital) return false;
    const registro = this.carregar();
    const confirmados = typeof registro === 'object' ? registro.confirmados : [];
    const confirmado = { ...this.pendente.certificado, registradoEm: new Date(this.deps.agora()).toISOString() };
    this.pendente = undefined;
    this.salvar({ formato: 1, confirmados: [...confirmados, confirmado] });
    getLogger('gdl').info('Certificado do GDL confirmado pelo usuário.', { impressaoDigital, emissor: confirmado.emissor });
    return true;
  }

  /** Troca o erro de rede genérico pela causa real quando a conexão foi pausada por este serviço. */
  explicarFalha(erro: unknown, url: string): unknown {
    if (!this.pendente || new URL(url).hostname !== HOST_GDL_PRODUCAO
      || !(erro instanceof Error) || !erro.message.includes('ERR_CERT_AUTHORITY_INVALID')) return erro;
    return Object.assign(new Error(MENSAGEM_CERTIFICADO_ALTERADO, { cause: erro }), { code: CODIGO_CERTIFICADO_ALTERADO });
  }

  private pausar(motivo: string, requisicao: RequisicaoCertificado, registro: EstadoRegistro): void {
    const mudou = this.pendente?.certificado.impressaoDigital !== requisicao.certificate.fingerprint;
    this.avisar('Certificado do GDL diferente do memorizado; acesso pausado até a confirmação.', motivo, requisicao);
    if (!mudou) return;
    this.pendente = {
      certificado: this.descrever(requisicao),
      anterior: typeof registro === 'object' ? registro.confirmados.at(-1) : undefined,
    };
    for (const ouvinte of this.ouvintes) ouvinte();
  }

  private apresentar({ impressaoDigital, emissor, validoAte }: CertificadoRegistrado): CertificadoGdl {
    const hexadecimal = Buffer.from(impressaoDigital.replace(/^sha256\//, ''), 'base64').toString('hex').toUpperCase();
    return { impressaoDigital, emissor, validoAte, impressaoHexadecimal: hexadecimal.match(/../g)?.join(':') ?? impressaoDigital };
  }

  private nomeConfere(pem: string): boolean {
    try {
      return new X509Certificate(pem).checkHost(HOST_GDL_PRODUCAO) !== undefined;
    } catch {
      return false;
    }
  }

  private descrever({ certificate }: RequisicaoCertificado): CertificadoRegistrado {
    return {
      host: HOST_GDL_PRODUCAO,
      impressaoDigital: certificate.fingerprint,
      emissor: certificate.issuerName,
      validoAte: new Date(certificate.validExpiry * 1000).toISOString(),
      registradoEm: new Date(this.deps.agora()).toISOString(),
    };
  }

  // Uma vez por certificado e motivo a cada execução: cada conexão nova passa por aqui.
  private avisar(mensagem: string, motivo: string, { verificationResult, certificate }: RequisicaoCertificado): void {
    const chave = `${motivo}:${certificate.fingerprint}`;
    if (this.avisados.has(chave)) return;
    this.avisados.add(chave);
    getLogger('gdl').warn(mensagem, {
      motivo,
      host: HOST_GDL_PRODUCAO,
      erro: verificationResult,
      emissor: certificate.issuerName,
      impressaoDigital: certificate.fingerprint,
      validoAte: new Date(certificate.validExpiry * 1000).toISOString(),
    });
  }

  private carregar(): EstadoRegistro {
    if (this.registro) return this.registro;
    try {
      const caminho = this.deps.obterCaminho();
      this.registro = fs.existsSync(caminho)
        ? registroSchema.parse(JSON.parse(fs.readFileSync(caminho, 'utf8')))
        : 'ausente';
    } catch (error) {
      this.registro = 'corrompido';
      getLogger('gdl').warn('Registro de certificados do GDL ilegível', {
        erro: error instanceof Error ? error.message : 'Erro inesperado',
      });
    }
    return this.registro;
  }

  private salvar(registro: RegistroCertificados): void {
    this.registro = registro;
    try {
      const caminho = this.deps.obterCaminho();
      const temporario = `${caminho}.parcial`;
      fs.mkdirSync(path.dirname(caminho), { recursive: true });
      fs.writeFileSync(temporario, JSON.stringify(registro), 'utf8');
      fs.renameSync(temporario, caminho);
    } catch (error) {
      getLogger('gdl').warn('Não foi possível gravar o certificado do GDL; o registro segue em memória', {
        erro: error instanceof Error ? error.message : 'Erro inesperado',
      });
    }
  }
}

export const gdlCertificadoService = new GdlCertificadoService();
