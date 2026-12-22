#!/usr/bin/env node
// Configura o Graphify no computador: pacote, skill oficial, hooks do Git e grafo local.
// Uso: npm run graphify:configurar (pode ser repetido; não duplica nada).
// Para atualizar o Graphify em todos os computadores, altere VERSAO e faça o commit:
// cada um reaplica este script no próximo git pull.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSAO = '0.9.132';
const WINDOWS = process.platform === 'win32';
const MODO_HOOK = process.argv.includes('--hook');
const LOCALIZADOR = WINDOWS ? 'where' : 'which';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function executar(comando, args, opcoes = {}) {
  return spawnSync(comando, args, {
    cwd: raiz,
    encoding: 'utf8',
    env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    ...opcoes,
  });
}

function falhar(mensagem) {
  console.error(mensagem);
  process.exit(1);
}

function exigir(comando, args, descricao) {
  if (executar(comando, args, { stdio: 'inherit' }).status !== 0) {
    falhar(`Falha em: ${descricao}. Corrija o erro acima e rode o comando novamente.`);
  }
}

function localizarGraphify() {
  const busca = executar(LOCALIZADOR, ['graphify']);
  const candidatos = busca.status === 0 ? busca.stdout.trim().split(/\r?\n/) : [];
  if (WINDOWS && process.env.APPDATA) {
    const base = path.join(process.env.APPDATA, 'Python');
    if (existsSync(base)) {
      for (const pasta of readdirSync(base)) {
        candidatos.push(path.join(base, pasta, 'Scripts', 'graphify.exe'));
      }
    }
  } else {
    candidatos.push(path.join(os.homedir(), '.local', 'bin', 'graphify'));
  }

  for (const comando of candidatos) {
    const resultado = executar(comando, ['--version']);
    const versao = resultado.stdout?.match(/\d+\.\d+\.\d+/)?.[0];
    if (resultado.status === 0 && versao) return { comando, versao };
  }
  return null;
}

function instalarPacote(atual) {
  // Atualiza no mesmo Python que já tem o graphify, para não criar uma segunda cópia.
  const vizinho = atual && path.join(path.dirname(path.dirname(atual.comando)), 'python.exe');
  const python = vizinho && existsSync(vizinho) ? vizinho : WINDOWS ? 'py' : 'python3';
  console.log(`Instalando graphifyy ${VERSAO}...`);
  exigir(python, ['-m', 'pip', 'install', `graphifyy==${VERSAO}`], `instalar graphifyy ${VERSAO}`);
}

/** Remove a skill escrita à mão que ficava no projeto; cópias oficiais têm .graphify_version. */
function removerSkillLocal() {
  const pasta = path.join(raiz, '.claude', 'skills', 'graphify');
  if (!existsSync(pasta) || existsSync(path.join(pasta, '.graphify_version'))) return;
  rmSync(pasta, { recursive: true, force: true });
  console.log('Skill antiga do projeto removida (.claude/skills/graphify).');
}

/** O graph.json não é versionado, então o merge driver registrado pelo hook install nunca atua. */
function removerMergeDriver() {
  for (const chave of ['merge.graphify.name', 'merge.graphify.driver']) {
    executar('git', ['config', '--unset', chave]);
  }
  const arquivo = path.join(raiz, '.gitattributes');
  if (!existsSync(arquivo)) return;
  const linhas = readFileSync(arquivo, 'utf8').split(/\r?\n/);
  const restantes = linhas.filter((linha) => !linha.includes('merge=graphify'));
  if (restantes.every((linha) => !linha.trim())) rmSync(arquivo);
  else if (restantes.length !== linhas.length) writeFileSync(arquivo, restantes.join('\n'));
}

function removerBloco(conteudo, nome) {
  return conteudo.replace(new RegExp(`\\n*# ${nome}-start[\\s\\S]*?# ${nome}-end`, 'g'), '');
}

/** Reaplica este script quando ele chega alterado por pull, merge ou rebase. */
function instalarReaplicacao(hook, condicao) {
  const resultado = executar('git', ['rev-parse', '--git-path', `hooks/${hook}`]);
  if (resultado.status !== 0) falhar('Não foi possível localizar os hooks do Git.');
  const arquivo = path.resolve(raiz, resultado.stdout.trim());

  const bloco = `# graphify-configurar-start
# Gerado por: npm run graphify:configurar
if ${condicao}git rev-parse -q --verify ORIG_HEAD >/dev/null 2>&1 && ! git diff --quiet ORIG_HEAD HEAD -- scripts/graphify/configurar.mjs; then
    if [ -f scripts/graphify/configurar.mjs ] && command -v node >/dev/null 2>&1; then
        _GRAPHIFY_CONF_LOG="\${HOME}/.cache/graphify-configurar.log"
        mkdir -p "$(dirname "$_GRAPHIFY_CONF_LOG")"
        echo "[graphify] configuração alterada; reaplicando em segundo plano (log: $_GRAPHIFY_CONF_LOG)"
        nohup node scripts/graphify/configurar.mjs --hook > "$_GRAPHIFY_CONF_LOG" 2>&1 < /dev/null &
    else
        echo "[graphify] configuração alterada; rode: npm run graphify:configurar"
    fi
fi
# graphify-configurar-end`;

  const atual = readFileSync(arquivo, 'utf8');
  // "graphify-post-merge" é o bloco antigo, substituído pelo hook oficial.
  const base = removerBloco(removerBloco(atual, 'graphify-post-merge'), 'graphify-configurar');
  const novo = `${base.trimEnd()}\n\n${bloco}\n`;
  if (novo !== atual) writeFileSync(arquivo, novo);
}

let graphify = localizarGraphify();
const atualizar = graphify?.versao !== VERSAO;
if (atualizar) {
  instalarPacote(graphify);
  graphify = localizarGraphify();
}
if (graphify?.versao !== VERSAO) {
  falhar(
    `O graphify em uso é ${graphify?.versao ?? 'inexistente'}, mas o projeto exige ${VERSAO}. Remova outras instalações (pip, pipx ou uv) e rode novamente.`
  );
}
if (executar(LOCALIZADOR, ['graphify']).status !== 0) {
  console.warn(`Aviso: adicione ${path.dirname(graphify.comando)} ao PATH para usar a skill /graphify.`);
}

exigir(graphify.comando, ['install'], 'graphify install (skill oficial)');
removerSkillLocal();
exigir(graphify.comando, ['hook', 'install'], 'graphify hook install');
removerMergeDriver();
instalarReaplicacao('post-merge', '');
instalarReaplicacao('post-rewrite', '[ "${1:-}" = "rebase" ] && ');
// No modo hook, o próprio Graphify já reconstrói o grafo; só repete após trocar de versão.
if (!MODO_HOOK || atualizar) exigir(graphify.comando, ['update', '.'], 'graphify update');
console.log(`Graphify ${VERSAO} configurado nesta máquina.`);
