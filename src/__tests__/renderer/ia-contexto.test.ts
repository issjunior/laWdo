import { describe, expect, it } from 'vitest'

import { prepararHtmlContextoIa, protegerHtmlContextoIa, resolverHtmlContextoIa, resolverTextoContextoIa } from '@/lib/ia-contexto'
import { criarChaveMemoriaConsultaIa } from '@/lib/ia-consulta-contexto'

describe('contexto resolvido da IA', () => {
  it('usa o texto personalizado da ocorrência após atualizar os dados da REP', () => {
    const htmlPersonalizado = encodeURIComponent('<strong>Valor</strong><br>local')
    const html = `<span data-placeholder="{{arma}}" data-placeholder-personalizado-html="${htmlPersonalizado}">{{arma}}</span>`
    const mapa = { arma: { chave: 'arma', valor: 'Valor novo da REP', preenchido: true, formato: 'texto' as const } }
    expect(resolverTextoContextoIa(html, mapa)).toBe('Valor local')
    expect(resolverHtmlContextoIa(html, mapa)).toContain('<strong>Valor</strong><br>local')
  })
  it('substitui placeholders por dados reais sem alterar o HTML original', () => {
    const html = '<p>Na data de <span data-placeholder="{{data_extenso_recebimento_rep}}">{{data_extenso_recebimento_rep}}</span>, em {{cidade}}.</p>'
    const resultado = resolverTextoContextoIa(html, {
      data_extenso_recebimento_rep: {
        chave: 'data_extenso_recebimento_rep',
        valor: '4 de agosto de 2026',
        preenchido: true,
        formato: 'texto',
      },
      cidade: {
        chave: 'cidade',
        valor: 'Curitiba',
        preenchido: true,
        formato: 'texto',
      },
    })

    expect(resultado).toBe('Na data de 4 de agosto de 2026, em Curitiba.')
    expect(html).toContain('{{data_extenso_recebimento_rep}}')
  })

  it('identifica dados ausentes sem enviar a sintaxe de placeholder', () => {
    const resultado = resolverTextoContextoIa('<p>{{campo_ausente}}</p>', {})

    expect(resultado).toBe('[dado não preenchido: campo_ausente]')
    expect(resultado).not.toContain('{{')
  })

  it('preserva a tabela ao resolver placeholders para consulta factual', () => {
    const resultado = resolverHtmlContextoIa('<table><tbody><tr><td>{{arma}}</td><td><span data-placeholder="{{exame}}">{{exame}}</span></td></tr></tbody></table>', {
      arma: { chave: 'arma', valor: 'Revólver', preenchido: true, formato: 'texto' },
      exame: { chave: 'exame', valor: 'Prestabilidade', preenchido: true, formato: 'texto' },
    })

    expect(resultado).toContain('<table>')
    expect(resultado).toContain('Revólver')
    expect(resultado).toContain('Prestabilidade')
    expect(resultado).not.toContain('{{')
  })

  it('isola a memória consultiva quando o fingerprint do escopo muda', () => {
    const memoria = new Map<string, Array<{ pergunta: string; resposta: string }>>()
    const chaveAnterior = criarChaveMemoriaConsultaIa('secao', 2, 'fingerprint-anterior')
    const chaveAtual = criarChaveMemoriaConsultaIa('secao', 2, 'fingerprint-atual')
    memoria.set(chaveAnterior, [{ pergunta: 'Qual é a arma?', resposta: 'Arma A.' }])

    expect(chaveAtual).not.toBe(chaveAnterior)
    expect(memoria.get(chaveAtual)).toBeUndefined()
  })

  it('só preenche os campos com dados reais fora do modo protegido', () => {
    const html = '<p>Vítima <span data-placeholder="{{vitima}}">{{vitima}}</span>, em {{cidade}}.</p>'
    const mapa = {
      vitima: { chave: 'vitima', valor: 'João da Silva', preenchido: true, formato: 'texto' as const },
      cidade: { chave: 'cidade', valor: 'Curitiba', preenchido: true, formato: 'texto' as const },
    }

    const protegido = prepararHtmlContextoIa(html, mapa, true)
    expect(protegido).not.toContain('João da Silva')
    expect(protegido).not.toContain('Curitiba')

    const integral = prepararHtmlContextoIa(html, mapa, false)
    expect(integral).toContain('João da Silva')
    expect(integral).toContain('Curitiba')
  })

  it('não deixa valor de campo no contexto protegido e separa a memória por modo', () => {
    const personalizado = encodeURIComponent('<b>Maria Personalizada</b>')
    const resultado = protegerHtmlContextoIa(
      '<p>Vítima <span data-placeholder="{{vitima}}">João Resolvido</span> e '
      + `<span data-placeholder="{{arma}}" data-placeholder-personalizado-html="${personalizado}">Maria Personalizada</span>, {{cidade}}.</p>`
      + '<table data-placeholder-tabela-personalizada="true"><tbody><tr><td>Célula Sigilosa</td></tr></tbody></table>',
    )

    for (const valor of ['João Resolvido', 'Maria', 'Personalizada', 'Célula Sigilosa', '{{', 'data-placeholder']) {
      expect(resultado).not.toContain(valor)
    }
    expect(resultado.match(/\[campo protegido\]/g)).toHaveLength(4)
    expect(criarChaveMemoriaConsultaIa('secao', 0, 'abc', true)).not.toBe(criarChaveMemoriaConsultaIa('secao', 0, 'abc'))
  })
})
