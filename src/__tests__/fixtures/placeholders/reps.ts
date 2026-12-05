import { criarDadosB601 } from '../../../shared/types/b601.types';
import type { PecaBalistica } from '../../../shared/types/pecas-balistica.types';
import type { ExportacaoContext } from '../../../renderer/lib/exportacao-placeholders';

export const PERITO_SESSAO = {
  id: '1', username: 'perito', name: 'Perita de Exemplo', email: 'perita@exemplo.test',
  cargo: 'Perito Criminal', forma_tratamento: 'feminino', lotacao: 'Curitiba', matricula: '123456', especialidade: 'Balística',
};

function criarPeca(
  tipoCodigo: string,
  tipoPeca: string,
  indice: number,
  personalizados: Record<string, string> = {},
): PecaBalistica {
  return {
    idLocal: `peca-${tipoCodigo}-${indice}`, origem: 'gdl', alteradaLocalmente: false, tipoCodigo, tipoPeca,
    comuns: {
      identificacao: `Item ${indice}`, quantidade: indice, unidadeMedida: 'UNIDADES', quantidadeDescricao: '',
      examinadoInLoco: false, dataEntrada: '2026-07-01', lacreEntrada: `LE-${indice}`,
      lacreSaida: indice % 2 ? `LS-${indice}` : '', dataLiberacao: '', codigoVestigio: '', consumida: 'N', observacao: '',
    },
    personalizados: Object.fromEntries(Object.entries(personalizados).map(([campo, valor]) => [`${tipoCodigo}:${campo}`, valor])),
    extrasGdl: {},
  };
}

function pecasB602(quantidade: number): PecaBalistica[] {
  return Array.from({ length: quantidade }, (_, posicao) => {
    const indice = posicao + 1;
    if (posicao % 3 === 0) {
      return criarPeca('104', 'PISTOLA(S)', indice, {
        marca_arma: '2', modelo: `G${indice}`, calibre_nominal: '9mm Luger', numero_serie: `SER${indice}`, funcionamento: 'Eficiente',
      });
    }
    if (posicao % 3 === 1) return criarPeca('101', 'ESTOJO(S)', indice, { origem_coleta: '94' });
    return criarPeca('17', 'CARTUCHO(S)', indice, { calibre_nominal_cartucho: '9mm Luger', marca_cartucho: 'CBC' });
  });
}

function criarContexto(codigo: string, especificos: Record<string, unknown>): ExportacaoContext {
  return {
    larguraUtilTabelasCm: 16,
    solicitanteNome: '',
    tipoExameNome: `Exame ${codigo}`,
    tipoExameCodigo: codigo,
    placeholdersPersonalizados: [{ chave: 'meu_campo', valor: 'Valor personalizado' }],
    repData: {
      numero: '100/2026', data_requisicao: '2026-07-01', prazo: '2026-07-30', tipo_solicitacao: 'Ofício',
      numero_documento: '45/2026', data_documento: '2026-06-28', data_acionamento: '2026-07-01T08:30:00',
      data_chegada: '2026-07-01T09:00:00', data_saida: '2026-07-01T10:00:00', observacoes: 'Quesito de exemplo',
      local_fato: 'Rua Exemplo, 10', autoridade_solicitante: 'Autoridade de Exemplo', latitude: '-25.4', longitude: '-49.2',
      campos_especificos: JSON.stringify({
        integracaoGdl: { dadosSolicitacao: { orgao: 'DELEGACIA DE EXEMPLO', cidade: 'CURITIBA', autoridade: 'Autoridade GDL' } },
        ...especificos,
      }),
    },
  };
}

const investigacao = {
  envolvidos: ['Pessoa Um', 'Pessoa Dois'], data_ocorrencia: '2026-06-20',
  local: { bairro: 'Centro', cidade: 'Curitiba', uf: 'PR' }, numero_bo: '2026/1', numero_ip: '2026/2', solicitante_nome: '',
};

export const CONTEXTOS_GOLDEN: Record<string, ExportacaoContext> = {
  b601: criarContexto('B-601', {
    b601: {
      ...criarDadosB601(), ...investigacao,
      pecas: [
        criarPeca('105', 'PROJÉTEIS', 1, { origem_coleta: '93' }),
        criarPeca('101', 'ESTOJO(S)', 2, { origem_coleta: '94' }),
      ],
    },
  }),
  b602: criarContexto('B-602', { b602: { ...investigacao, pecas: pecasB602(3) } }),
  'b602-muitas-pecas': criarContexto('B-602', { b602: { ...investigacao, pecas: pecasB602(30) } }),
  i801: criarContexto('I-801', {
    i801: {
      pecas: [{
        tipoPeca: 'AUTOMÓVEL(EIS)', tipoCodigo: 'automovel',
        comuns: { identificacao: 'Veículo apreendido', quantidade: 1, unidadeMedida: 'UNIDADES', dataEntrada: '2026-07-01', materialIncinerado: 'N' },
        personalizados: { placa: 'ABC1D23', chassi_aparente: '9BW000', marca: 'Marca', modelo: 'Modelo', cor: 'Prata' },
        extrasGdl: {},
      }],
    },
  }),
};
