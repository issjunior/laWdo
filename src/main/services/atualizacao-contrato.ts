// Contrato do manifesto lido pelas versões já instaladas. Alterar campos ou valores aceitos muda
// os bytes assinados e impede essas instalações de receber atualizações.
import { createPublicKey, verify } from 'node:crypto';
import path from 'node:path';
import type {
  ArquiteturaAtualizacao,
  ArtefatoAtualizacao,
  ManifestoAtualizacao,
  PlataformaAtualizacao,
} from '../../shared/atualizacao/atualizacao.types.js';

const HASH_SHA256 = /^[a-f0-9]{64}$/;
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
const ASSINATURA_BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

export function compararVersoes(primeira: string, segunda: string): number {
  const primeiraPartes = primeira.match(SEMVER);
  const segundaPartes = segunda.match(SEMVER);
  if (!primeiraPartes || !segundaPartes) throw new Error('Versão SemVer inválida.');

  for (let indice = 1; indice <= 3; indice += 1) {
    const diferenca = Number(primeiraPartes[indice]) - Number(segundaPartes[indice]);
    if (diferenca !== 0) return diferenca;
  }

  const prePrimeira = primeiraPartes[4];
  const preSegunda = segundaPartes[4];
  if (!prePrimeira && !preSegunda) return 0;
  if (!prePrimeira) return 1;
  if (!preSegunda) return -1;
  return prePrimeira.localeCompare(preSegunda, 'en');
}

export function serializarCanonico(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(serializarCanonico).join(',')}]`;
  if (typeof valor === 'object' && valor !== null) {
    const objeto = valor as Record<string, unknown>;
    return `{${Object.keys(objeto).sort().map(chave => `${JSON.stringify(chave)}:${serializarCanonico(objeto[chave])}`).join(',')}}`;
  }
  if (typeof valor === 'undefined' || typeof valor === 'function' || typeof valor === 'symbol') {
    throw new Error('Manifesto contém valor não serializável.');
  }
  return JSON.stringify(valor);
}

export function textoObrigatorio(valor: unknown, campo: string): string {
  if (typeof valor !== 'string' || valor.trim() === '') throw new Error(`${campo} inválido.`);
  return valor.trim();
}

export function normalizarManifesto(valor: unknown): ManifestoAtualizacao {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) throw new Error('Manifesto inválido.');
  const manifesto = valor as Record<string, unknown>;
  const versao = textoObrigatorio(manifesto.versao, 'versao');
  if (!SEMVER.test(versao)) throw new Error('Versão do manifesto inválida.');
  const artefatosBrutos = manifesto.artefatos;
  if (!Array.isArray(artefatosBrutos) || artefatosBrutos.length === 0) throw new Error('Manifesto sem artefatos.');
  const artefatos = artefatosBrutos.map((valorArtefato): ArtefatoAtualizacao => {
    if (typeof valorArtefato !== 'object' || valorArtefato === null || Array.isArray(valorArtefato)) throw new Error('Artefato inválido.');
    const artefato = valorArtefato as Record<string, unknown>;
    const plataforma = textoObrigatorio(artefato.plataforma, 'plataforma');
    const arquitetura = textoObrigatorio(artefato.arquitetura, 'arquitetura');
    const formato = textoObrigatorio(artefato.formato, 'formato');
    const canal = textoObrigatorio(artefato.canal, 'canal');
    const hashSha256 = textoObrigatorio(artefato.hashSha256, 'hashSha256').toLowerCase();
    const url = textoObrigatorio(artefato.url, 'url');
    if (!['windows', 'linux', 'macos'].includes(plataforma) || !['x64', 'arm64'].includes(arquitetura)
      || !['nsis', 'AppImage', 'deb', 'dmg', 'zip'].includes(formato) || !['stable', 'experimental'].includes(canal)
      || !HASH_SHA256.test(hashSha256) || !Number.isSafeInteger(artefato.tamanho) || (artefato.tamanho as number) < 0
      || new URL(url).protocol !== 'https:') throw new Error('Artefato do manifesto inválido.');
    const nome = textoObrigatorio(artefato.nome, 'nome');
    if (path.basename(nome) !== nome) throw new Error('Nome do artefato inválido.');
    return { plataforma: plataforma as ArtefatoAtualizacao['plataforma'], arquitetura: arquitetura as ArtefatoAtualizacao['arquitetura'], formato: formato as ArtefatoAtualizacao['formato'], canal: canal as ArtefatoAtualizacao['canal'], nome, tamanho: artefato.tamanho as number, hashSha256, url };
  });
  const canais = manifesto.canais;
  if (!Array.isArray(canais) || !canais.every(canal => canal === 'stable' || canal === 'experimental')) throw new Error('Canais do manifesto inválidos.');
  if (typeof manifesto.requerBackupCompletoImagens !== 'boolean' || !Number.isSafeInteger(manifesto.versaoSchema) || (manifesto.versaoSchema as number) < 0) throw new Error('Metadados do manifesto inválidos.');
  const dataPublicacao = textoObrigatorio(manifesto.dataPublicacao, 'dataPublicacao');
  if (Number.isNaN(Date.parse(dataPublicacao))) throw new Error('Data de publicação inválida.');
  return { versaoManifesto: 1, versao, commit: textoObrigatorio(manifesto.commit, 'commit').toLowerCase(), dataPublicacao: new Date(dataPublicacao).toISOString(), canais: [...canais] as ManifestoAtualizacao['canais'], versaoSchema: manifesto.versaoSchema as number, requerBackupCompletoImagens: manifesto.requerBackupCompletoImagens, notas: textoObrigatorio(manifesto.notas, 'notas'), artefatos };
}

export function verificarAssinatura(manifesto: ManifestoAtualizacao, assinatura: string, chavePublica: string): boolean {
  if (!ASSINATURA_BASE64.test(assinatura)) return false;
  const bytes = Buffer.from(assinatura, 'base64');
  return bytes.length === 64 && verify(null, Buffer.from(serializarCanonico(manifesto), 'utf8'), createPublicKey(chavePublica), bytes);
}

export interface DispositivoAtualizacao {
  plataforma: PlataformaAtualizacao;
  arquitetura: ArquiteturaAtualizacao;
  /** O aplicativo está em execução como AppImage. */
  appImage: boolean;
}

export function selecionarArtefato(manifesto: ManifestoAtualizacao, dispositivo: DispositivoAtualizacao): ArtefatoAtualizacao | undefined {
  const { plataforma, arquitetura, appImage } = dispositivo;
  const formato = plataforma === 'windows' ? 'nsis' : plataforma === 'linux' ? (appImage ? 'AppImage' : 'deb') : undefined;
  return manifesto.artefatos.find(item => item.plataforma === plataforma && item.arquitetura === arquitetura
    && item.canal === 'stable' && (!formato || item.formato === formato));
}
