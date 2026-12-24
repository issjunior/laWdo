// Lê o certificado apresentado pelos servidores do GDL. Só faz o handshake TLS e encerra:
// não envia login, não faz requisição HTTP e não acessa REP. O resultado sai apenas no terminal.
import { lookup } from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';

const HOSTS_PADRAO = ['www.gdl.sesp.parana', 'iishml01.pr.gov.br'];
const TEMPO_LIMITE_PADRAO_MS = 10000;
const LEITURAS_PADRAO = 5;
const LIMITE_CADEIA = 10;

function impressoes(certificado) {
  const hexadecimal = certificado.fingerprint256;
  return {
    hexadecimal,
    // Mesmo formato que o Electron grava no log do laWdo.
    electron: `sha256/${Buffer.from(hexadecimal.replaceAll(':', ''), 'hex').toString('base64')}`,
  };
}

function descreverNome(nome) {
  return Object.entries(nome ?? {}).map(([campo, valor]) => `${campo}=${[valor].flat().join('+')}`).join(', ') || '(vazio)';
}

function lerCadeia(certificado) {
  const cadeia = [];
  const vistos = new Set();
  let atual = certificado;
  // O autoassinado aponta para si mesmo em issuerCertificate.
  while (atual?.fingerprint256 && !vistos.has(atual.fingerprint256) && cadeia.length < LIMITE_CADEIA) {
    vistos.add(atual.fingerprint256);
    cadeia.push({
      titular: descreverNome(atual.subject),
      emissor: descreverNome(atual.issuer),
      validoDe: new Date(atual.valid_from),
      validoAte: new Date(atual.valid_to),
      impressao: impressoes(atual),
    });
    atual = atual.issuerCertificate;
  }
  return cadeia;
}

function descreverValidade(cadeia, agora = new Date()) {
  const { validoDe, validoAte } = cadeia[0];
  if (agora < validoDe) return 'ainda não é válido';
  if (agora > validoAte) return 'VENCIDO';
  return `válido, faltam ${Math.floor((validoAte - agora) / 86_400_000)} dias`;
}

function lerCertificado({ host, endereco, porta, autoridades, tempoLimite }) {
  return new Promise(resolve => {
    let fase = 'TCP';
    let concluido = false;
    const concluir = resultado => {
      if (concluido) return;
      concluido = true;
      clearTimeout(temporizador);
      socket.destroy();
      resolve(resultado);
    };
    const falhar = (codigo, mensagem) => concluir({ falha: { fase, codigo, mensagem } });
    const temporizador = setTimeout(() => falhar('TEMPO_ESGOTADO', `sem resposta em ${tempoLimite} ms`), tempoLimite);
    const socket = tls.connect({
      host: endereco,
      port: porta,
      servername: net.isIP(host) ? '' : host,
      ca: autoridades,
      // Necessário para ler o certificado não confiável. Nenhum dado é enviado nesta conexão.
      rejectUnauthorized: false,
    });
    socket.once('connect', () => { fase = 'TLS'; });
    socket.once('error', erro => falhar(erro.code ?? 'ERRO', erro.message));
    socket.once('close', () => falhar('CONEXAO_ENCERRADA', 'o servidor encerrou a conexão'));
    socket.once('secureConnect', () => {
      const certificado = socket.getPeerCertificate(true);
      if (!certificado?.fingerprint256) {
        falhar('SEM_CERTIFICADO', 'o servidor não apresentou certificado');
        return;
      }
      const divergenciaNome = tls.checkServerIdentity(host, certificado);
      concluir({
        protocolo: socket.getProtocol(),
        codigoOpenSsl: socket.authorizationError ? String(socket.authorizationError.code ?? socket.authorizationError) : null,
        nomeConfere: !divergenciaNome,
        nomesCobertos: certificado.subjectaltname ?? '(sem nomes alternativos)',
        cadeia: lerCadeia(certificado),
      });
    });
  });
}

function imprimirCertificado(leitura) {
  const [servidor, ...restante] = leitura.cadeia;
  console.log(`    Impressão (log do laWdo): ${servidor.impressao.electron}`);
  console.log(`    Impressão SHA-256:        ${servidor.impressao.hexadecimal}`);
  console.log(`    Titular:                  ${servidor.titular}`);
  console.log(`    Emissor:                  ${servidor.emissor}`);
  console.log(`    Validade:                 ${servidor.validoDe.toISOString()} a ${servidor.validoAte.toISOString()} (${descreverValidade(leitura.cadeia)})`);
  console.log(`    Nomes cobertos:           ${leitura.nomesCobertos}`);
  console.log(`    Nome confere com o host:  ${leitura.nomeConfere ? 'sim' : 'NÃO'}`);
  console.log(`    Código OpenSSL:           ${leitura.codigoOpenSsl ?? 'nenhum (confiável)'}`);
  console.log(`    Protocolo:                ${leitura.protocolo}`);
  console.log(`    Restante da cadeia:       ${restante.length === 0 ? 'nenhum' : ''}`);
  for (const item of restante) console.log(`      - ${item.titular} | até ${item.validoAte.toISOString()} | ${item.impressao.electron}`);
}

async function verificarHost({ host, porta = 443, autoridades, leituras = LEITURAS_PADRAO, tempoLimite = TEMPO_LIMITE_PADRAO_MS }) {
  console.log(`\n${host}:${porta}`);
  let enderecos;
  try {
    enderecos = (await lookup(host, { all: true })).map(item => item.address);
  } catch (erro) {
    console.log(`  Falha na fase DNS: ${erro.code ?? 'ERRO'} (nome não encontrado; confira a rede ou a VPN)`);
    return { host, distintos: 0, falhas: 1 };
  }
  console.log(`  Endereços: ${enderecos.join(', ')}`);

  const distintos = new Map();
  let falhas = 0;
  for (const endereco of enderecos) {
    // Um balanceador pode esconder mais de um servidor no mesmo endereço.
    for (let indice = 0; indice < leituras; indice++) {
      const leitura = await lerCertificado({ host, endereco, porta, autoridades, tempoLimite });
      if (leitura.falha) {
        falhas++;
        console.log(`  ${endereco}, leitura ${indice + 1}: falha na fase ${leitura.falha.fase}: ${leitura.falha.codigo} (${leitura.falha.mensagem})`);
        // Sem conexão ou sem resposta, repetir só prolonga a espera.
        if (leitura.falha.fase === 'TCP' || leitura.falha.codigo === 'TEMPO_ESGOTADO') break;
        continue;
      }
      const chave = leitura.cadeia[0].impressao.electron;
      const registro = distintos.get(chave) ?? { leitura, vezes: 0, enderecos: new Set() };
      registro.vezes++;
      registro.enderecos.add(endereco);
      distintos.set(chave, registro);
    }
  }

  console.log(`  Certificados distintos: ${distintos.size}`);
  let numero = 0;
  for (const { leitura, vezes, enderecos: origens } of distintos.values()) {
    console.log(`  [${++numero}] visto ${vezes} vez(es) em ${[...origens].join(', ')}`);
    imprimirCertificado(leitura);
  }
  return { host, distintos: distintos.size, falhas };
}

function lerAlvo(argumento) {
  const url = new URL(`https://${argumento}`);
  if (url.host !== argumento.toLowerCase() && `${url.host}:443` !== argumento.toLowerCase()) {
    throw new Error(`Informe apenas host ou host:porta, sem caminho nem credenciais: ${argumento}`);
  }
  return { host: url.hostname, porta: Number(url.port || 443) };
}

async function executar() {
  const args = process.argv.slice(2);
  if (args.includes('--ajuda') || args.includes('-h')) {
    console.log('Uso: node scripts/gdl/verificar-certificado.mjs [host[:porta] ...]');
    console.log(`Sem argumentos, verifica ${HOSTS_PADRAO.join(' e ')}.`);
    return;
  }
  const alvos = (args.length > 0 ? args : HOSTS_PADRAO).map(lerAlvo);
  // O Node não consulta as autoridades do sistema por padrão.
  const autoridades = [...new Set([...tls.getCACertificates('default'), ...tls.getCACertificates('system')])];

  console.log(`Leitura de certificado em ${new Date().toISOString()}. Nenhuma credencial é enviada.`);
  let semCertificado = false;
  for (const alvo of alvos) {
    const resultado = await verificarHost({ ...alvo, autoridades });
    if (resultado.distintos === 0) semCertificado = true;
  }
  console.log('\nO código OpenSSL não equivale ao código do Electron. O script ignora o proxy do sistema.');
  if (semCertificado) process.exitCode = 1;
}

executar().catch(erro => {
  console.error(`Erro ao verificar o certificado: ${erro instanceof Error ? erro.message : 'Erro inesperado'}`);
  process.exitCode = 1;
});
