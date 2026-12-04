import { describe, expect, it } from 'vitest';

import { PLACEHOLDERS_ITEM_I801 } from '../../shared/catalogos/i801.catalogo';
import { CATEGORIAS_PLACEHOLDERS_EXAME } from '../../shared/catalogos/placeholders-comuns.catalogo';
import { ehChaveIncineradoI801 } from '../../shared/gdl/i801-campos-adicionais';

describe('ehChaveIncineradoI801', () => {
  it.each(['incinerado', 'Incinerado', 'INCINERADO', 'mat_incinerado', 'matIncinerado', 'Material incinerado', 'materialincinerado'])(
    'reconhece a chave "%s" como material incinerado',
    chave => {
      expect(ehChaveIncineradoI801(chave)).toBe(true);
    },
  );

  it.each(['identificacao', 'incineradoParcial', 'incinerar', '', 'codpeca'])('não confunde a chave "%s" com material incinerado', chave => {
    expect(ehChaveIncineradoI801(chave)).toBe(false);
  });
});

describe('PLACEHOLDERS_ITEM_I801', () => {
  it('expõe os campos base do item antes dos personalizados', () => {
    const campos = PLACEHOLDERS_ITEM_I801.map(item => item.campo);
    expect(campos.slice(0, 5)).toEqual(['tipo', 'identificacao', 'quantidade', 'medida', 'data_entrada']);
  });

  it('inclui o material incinerado como último campo', () => {
    expect(PLACEHOLDERS_ITEM_I801.at(-1)).toEqual({ campo: 'incinerado', label: 'Material incinerado' });
  });

  it('não repete campos nem deixa rótulos vazios', () => {
    const campos = PLACEHOLDERS_ITEM_I801.map(item => item.campo);
    expect(new Set(campos).size).toBe(campos.length);
    for (const { campo, label } of PLACEHOLDERS_ITEM_I801) {
      expect(campo).toMatch(/^[a-z0-9_]+$/);
      expect(label.trim().length).toBeGreaterThan(0);
    }
  });
});

describe('CATEGORIAS_PLACEHOLDERS_EXAME', () => {
  it('mantém as categorias de sistema de B-601, I-801 e B-602 com ids estáveis', () => {
    expect(CATEGORIAS_PLACEHOLDERS_EXAME.map(categoria => categoria.id)).toEqual(['cat-exam-B-601', 'cat-exam-I-801', 'cat-exam-B-602']);
  });

  it('ordena as categorias de exame de forma única e como sistema', () => {
    const ordens = CATEGORIAS_PLACEHOLDERS_EXAME.map(categoria => categoria.ordem);
    expect(new Set(ordens).size).toBe(ordens.length);
    for (const categoria of CATEGORIAS_PLACEHOLDERS_EXAME) {
      expect(categoria.is_sistema).toBe(1);
      expect(categoria.label.startsWith(categoria.codigo)).toBe(true);
    }
  });
});
