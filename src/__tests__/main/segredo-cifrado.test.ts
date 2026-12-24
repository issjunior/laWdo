import { describe, expect, it } from 'vitest';
import { descartarCredenciaisIlegiveis, pareceSegredoCifrado } from '../../main/utils/segredo-cifrado';

const cifrado = (prefixo: string) => Buffer.concat([Buffer.from(prefixo), Buffer.alloc(28, 7)]).toString('base64');
const dpapi = Buffer.concat([Buffer.from('01000000d08c9ddf0115d1118c7a00c04fc297eb', 'hex'), Buffer.alloc(40, 9)]).toString('base64');

describe('segredo que continua cifrado após a leitura', () => {
  it.each([['v10', cifrado('v10')], ['v11', cifrado('v11')], ['DPAPI', dpapi]])('reconhece o formato %s', (_formato, valor) => {
    expect(pareceSegredoCifrado(valor)).toBe(true);
  });

  it.each([
    '', 'perito.ficticio', '52998224725', '529.982.247-25', 'v10', 'djEwMTIz', 'SenhaFicticia2026',
    'gsk_chave-ficticia', Buffer.from('uma senha longa qualquer em base64').toString('base64'), `${cifrado('v10')}\n`,
  ])('não confunde o texto comum "%s"', valor => {
    expect(pareceSegredoCifrado(valor)).toBe(false);
  });

  it('login ou senha ilegível descarta os dois, sem mostrar nem enviar metade do acesso', () => {
    const cpfUsuario = '52998224725';
    const esperado = { login: '', senha: '', cpfUsuario, ilegiveis: true };
    expect(descartarCredenciaisIlegiveis({ login: cifrado('v10'), senha: 'senha', cpfUsuario })).toEqual(esperado);
    expect(descartarCredenciaisIlegiveis({ login: 'perito', senha: cifrado('v10'), cpfUsuario })).toEqual(esperado);
  });

  it('CPF ilegível fica apenas ausente e credencial não cadastrada não é ilegível', () => {
    expect(descartarCredenciaisIlegiveis({ login: 'perito', senha: 'senha', cpfUsuario: cifrado('v10') }))
      .toEqual({ login: 'perito', senha: 'senha', cpfUsuario: '', ilegiveis: false });
    expect(descartarCredenciaisIlegiveis({ login: null, senha: null, cpfUsuario: null }))
      .toEqual({ login: '', senha: '', cpfUsuario: '', ilegiveis: false });
  });
});
