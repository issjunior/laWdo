import { CATEGORIAS_ANCORA } from '../../shared/catalogos/placeholders-comuns.catalogo.js';
import { normalizarChave } from '../../shared/placeholders/referencia.js';
import { ehAlias, ehChaveSistema, personalizadoIgnorado } from '../../shared/placeholders/registro.js';
import { getLogger } from '../utils/logger.js';
import { executeNonQuery, executeQuery } from './sqlite.js';

const log = getLogger('database');

const CATEGORIA_PERSONALIZADOS = 'cat-personalizados';

/** Chaves que a leitura ampla aceita, mas que um editor antigo pode não reconhecer. */
const CHAVE_SIMPLES = /^[\w.-]+$/;

interface LinhaPlaceholder {
  id: string;
  chave: string;
  valor: string;
  categoria_id: string | null;
  categoria_sistema: number | null;
}

/**
 * Rótulo e chave são únicos: a categoria do usuário que ocupa o do sistema é
 * renomeada, sem perder placeholders nem subcategorias.
 */
async function liberarIdentificador(coluna: 'label' | 'chave', valor: string, idSistema: string): Promise<void> {
  const [conflito] = await executeQuery<{ id: string }>(
    `SELECT id FROM categorias_placeholders WHERE ${coluna} = ? AND id != ?`, [valor, idSistema]
  );
  if (!conflito) return;

  const base = `${valor}${coluna === 'label' ? ' (personalizada)' : '_personalizada'}`;
  let novo = base;
  for (let n = 2; (await executeQuery(
    `SELECT id FROM categorias_placeholders WHERE ${coluna} = ?`, [novo]
  )).length > 0; n++) novo = `${base}_${n}`;

  await executeNonQuery(
    `UPDATE categorias_placeholders SET ${coluna} = ?, updated_at = ? WHERE id = ?`,
    [novo, new Date().toISOString(), conflito.id]
  );
  log.warn('Categoria renomeada por conflito com categoria do sistema', { id: conflito.id, coluna });
}

/** Âncoras de chave estrangeira com IDs fixos. A do usuário só é criada, nunca sobrescrita. */
export async function garantirCategoriasAncora(): Promise<void> {
  for (const categoria of CATEGORIAS_ANCORA) {
    const [existente] = await executeQuery<{ id: string }>(
      'SELECT id FROM categorias_placeholders WHERE id = ?', [categoria.id]
    );
    if (existente && !categoria.is_sistema) continue;

    await liberarIdentificador('label', categoria.label, categoria.id);
    await liberarIdentificador('chave', categoria.chave, categoria.id);
    const dados = [categoria.chave, categoria.label, categoria.descricao, categoria.cor, categoria.icone, categoria.is_sistema, categoria.ordem];

    if (existente) {
      await executeNonQuery(
        'UPDATE categorias_placeholders SET chave = ?, label = ?, descricao = ?, cor = ?, icone = ?, is_sistema = ?, ordem = ?, updated_at = ? WHERE id = ?',
        [...dados, new Date().toISOString(), categoria.id]
      );
    } else {
      await executeNonQuery(
        'INSERT INTO categorias_placeholders (chave, label, descricao, cor, icone, is_sistema, ordem, id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [...dados, categoria.id]
      );
    }
  }
}

function chaveLivre(base: string, ocupadas: Set<string>): string {
  let nova = base;
  for (let n = 2; ocupadas.has(normalizarChave(nova)); n++) nova = `${base}_${n}`;
  ocupadas.add(normalizarChave(nova));
  return nova;
}

/**
 * Deixa no banco apenas os personalizados: as definições de sistema vivem no código.
 * Idempotente; o chamador abre a transação. Valores nunca vão para o log.
 */
export async function normalizarPersistenciaPlaceholders(): Promise<void> {
  await garantirCategoriasAncora();

  const linhas = await executeQuery<LinhaPlaceholder>(
    `SELECT p.id, p.chave, p.valor, p.categoria_id, c.is_sistema AS categoria_sistema
       FROM placeholders p LEFT JOIN categorias_placeholders c ON c.id = p.categoria_id
      ORDER BY p.created_at, p.rowid`
  );
  const ocupadas = new Set(linhas.map(linha => normalizarChave(linha.chave)));
  const personalizados: LinhaPlaceholder[] = [];
  let removidas = 0;

  for (const linha of linhas) {
    // Alias com valor próprio é o que o resolvedor usa hoje: continua como personalizado.
    if (!ehChaveSistema(linha.chave) || ehAlias(linha.chave) && !personalizadoIgnorado(linha.chave, linha.valor)) {
      personalizados.push(linha);
      continue;
    }
    const categoriaDoUsuario = linha.categoria_id !== null && linha.categoria_sistema !== 1;
    if (!linha.valor.trim() && !categoriaDoUsuario) {
      await executeNonQuery('DELETE FROM placeholders WHERE id = ?', [linha.id]);
      removidas++;
      continue;
    }
    const nova = chaveLivre(`${normalizarChave(linha.chave)}_personalizado`, ocupadas);
    await executeNonQuery(
      'UPDATE placeholders SET chave = ?, categoria_id = ?, updated_at = ? WHERE id = ?',
      [nova, CATEGORIA_PERSONALIZADOS, new Date().toISOString(), linha.id]
    );
    log.warn('Personalizado com chave de sistema renomeado', { anterior: linha.chave, nova });
  }

  const grupos = new Map<string, LinhaPlaceholder[]>();
  for (const linha of personalizados) {
    const normalizada = normalizarChave(linha.chave);
    grupos.set(normalizada, [...grupos.get(normalizada) ?? [], linha]);
    if (!CHAVE_SIMPLES.test(linha.chave)) log.warn('Personalizado com chave fora do padrão mantido', { chave: linha.chave });
  }
  for (const [normalizada, grupo] of grupos) {
    // Fica a escrita já normalizada; sem ela, a mais antiga.
    const mantida = grupo.find(linha => linha.chave === normalizada) ?? grupo[0];
    for (const linha of grupo.filter(item => item !== mantida)) {
      const nova = chaveLivre(`${linha.chave.trim()}_2`, ocupadas);
      await executeNonQuery('UPDATE placeholders SET chave = ?, updated_at = ? WHERE id = ?',
        [nova, new Date().toISOString(), linha.id]);
      log.warn('Personalizado renomeado por colisão de maiúsculas', { anterior: linha.chave, nova });
    }
  }

  const idsAncora = CATEGORIAS_ANCORA.map(categoria => categoria.id);
  await executeNonQuery(
    `DELETE FROM categorias_placeholders
      WHERE is_sistema = 1 AND id NOT IN (${idsAncora.map(() => '?').join(', ')})
        AND NOT EXISTS (SELECT 1 FROM placeholders p WHERE p.categoria_id = categorias_placeholders.id)
        AND NOT EXISTS (SELECT 1 FROM categorias_placeholders f WHERE f.parent_id = categorias_placeholders.id)`,
    idsAncora
  );

  if (removidas > 0) log.info('Cópias de placeholders do sistema removidas do banco', { removidas });
}
