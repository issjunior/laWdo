import React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertTriangle } from 'lucide-react';
import { EstadoLeituraConfiguracaoIa } from '@/components/ai/configuracao/EstadoLeituraConfiguracaoIa';
import { FaixaEmUsoIa } from '@/components/ai/configuracao/FaixaEmUsoIa';
import { SecaoConexaoIa } from '@/components/ai/configuracao/SecaoConexaoIa';
import { SecaoPrivacidadeIa } from '@/components/ai/configuracao/SecaoPrivacidadeIa';
import { SecaoRespostasIa } from '@/components/ai/configuracao/SecaoRespostasIa';
import { useConexaoProvedorIa } from '@/components/ai/configuracao/useConexaoProvedorIa';
import { InstrucaoReescritaIaCard } from '@/components/ai/InstrucaoReescritaIaCard';
import { InstrucoesFigurasIaCard } from '@/components/ai/InstrucoesFigurasIaCard';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CONFIGURACAO_PROVEDOR_IA_PADRAO, useConfiguracoesIa, type CamposProvedorIa, type GrupoConfiguracaoIa } from '@/hooks/useConfiguracoesIa';
import { obterModeloIa } from '@shared/catalogos/modelos-ia.catalogo';

const iaConfigSchema = z.object({
  provedor: z.enum(['groq', 'gemini']),
  apiKeyGroq: z.string().optional(),
  apiKeyGemini: z.string().optional(),
  modeloGroq: z.string(),
  modeloGemini: z.string(),
});

type AbaModelosIa = 'conexao' | 'privacidade' | 'respostas' | 'tarefas';

const ABAS: Array<{ valor: AbaModelosIa; rotulo: string; grupos: GrupoConfiguracaoIa[] }> = [
  { valor: 'conexao', rotulo: 'Conexão', grupos: ['provedor'] },
  { valor: 'privacidade', rotulo: 'Privacidade', grupos: ['privacidade'] },
  { valor: 'respostas', rotulo: 'Respostas', grupos: ['perfil'] },
  { valor: 'tarefas', rotulo: 'Tarefas', grupos: ['reescrita', 'figuras'] },
];

export const ModelosIAPage: React.FC = () => {
  const form = useForm<CamposProvedorIa>({
    resolver: zodResolver(iaConfigSchema),
    defaultValues: CONFIGURACAO_PROVEDOR_IA_PADRAO,
    mode: 'onBlur',
  });
  const {
    estados, motivosErro, recarregarGrupo, perfil, setPerfil, privacidade, setPrivacidade,
    instrucoesFiguras, setInstrucoesFiguras, instrucaoReescrita, setInstrucaoReescrita,
    chavesConfiguradas, chavesProtegidas, atualizarChaveConfigurada, salvos, registrarSalvo, relerProvedorSalvo,
  } = useConfiguracoesIa(form);
  const conexao = useConexaoProvedorIa({ form, pronto: estados.provedor === 'pronto', atualizarChaveConfigurada, registrarSalvo, relerProvedorSalvo });

  const rascunho = form.watch();
  // A temperatura acompanha o modelo gravado, não a escolha ainda não salva.
  const referencia = salvos.provedor ?? rascunho;
  const temperaturaTemEfeito = obterModeloIa(referencia.provedor, referencia.provedor === 'gemini' ? referencia.modeloGemini : referencia.modeloGroq).aceitaTemperatura;

  const alterado: Record<AbaModelosIa, boolean> = {
    conexao: Boolean(rascunho.apiKeyGroq?.trim() || rascunho.apiKeyGemini?.trim() || (salvos.provedor && (
      rascunho.provedor !== salvos.provedor.provedor
      || rascunho.modeloGroq !== salvos.provedor.modeloGroq
      || rascunho.modeloGemini !== salvos.provedor.modeloGemini
    ))),
    privacidade: Boolean(salvos.privacidade && privacidade.enviarConteudoIntegral !== salvos.privacidade.enviarConteudoIntegral),
    respostas: Boolean(salvos.perfil && (
      perfil.tom !== salvos.perfil.tom
      || perfil.detalhamento !== salvos.perfil.detalhamento
      || perfil.instrucoesPersonalizadas !== salvos.perfil.instrucoesPersonalizadas
      || (perfil.temperatura ?? 0.2) !== (salvos.perfil.temperatura ?? 0.2)
    )),
    tarefas: Boolean(
      (salvos.reescrita && instrucaoReescrita.instrucao !== salvos.reescrita.instrucao)
      || (salvos.figuras && (['legenda', 'descricao'] as const).some(finalidade => (
        instrucoesFiguras[finalidade].instrucao !== salvos.figuras?.[finalidade].instrucao
        || instrucoesFiguras[finalidade].maxPalavras !== salvos.figuras?.[finalidade].maxPalavras
      ))),
    ),
  };

  return (
    <div className="container mx-auto space-y-6 p-4 md:p-6">
      <h1 className="text-2xl md:text-3xl font-bold">Modelos de IA</h1>
      <FaixaEmUsoIa
        salvos={salvos}
        estadoProvedor={estados.provedor}
        estadoPrivacidade={estados.privacidade}
        motivoErroPrivacidade={motivosErro.privacidade}
        chavesConfiguradas={chavesConfiguradas}
      />

      <Tabs defaultValue="conexao">
        <TabsList className="h-auto flex-wrap justify-start">
          {ABAS.map(aba => (
            <TabsTrigger key={aba.valor} value={aba.valor} className="gap-1.5">
              {aba.rotulo}
              {aba.grupos.some(grupo => estados[grupo] === 'erro') && (
                <>
                  <AlertTriangle className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                  <span className="sr-only">(falha de leitura)</span>
                </>
              )}
              {alterado[aba.valor] && (
                <>
                  <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
                  <span className="sr-only">(alteração não salva)</span>
                </>
              )}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="conexao">
          <SecaoConexaoIa
            form={form}
            conexao={conexao}
            estado={estados.provedor}
            motivoErro={motivosErro.provedor}
            tentarNovamente={() => void recarregarGrupo('provedor')}
            chavesConfiguradas={chavesConfiguradas}
            chavesProtegidas={chavesProtegidas}
          />
        </TabsContent>

        <TabsContent value="privacidade">
          <SecaoPrivacidadeIa
            privacidade={privacidade}
            onChange={setPrivacidade}
            estado={estados.privacidade}
            motivoErro={motivosErro.privacidade}
            tentarNovamente={() => void recarregarGrupo('privacidade')}
            onSalvo={valor => registrarSalvo('privacidade', valor)}
          />
        </TabsContent>

        <TabsContent value="respostas">
          <SecaoRespostasIa
            perfil={perfil}
            onChange={setPerfil}
            estado={estados.perfil}
            motivoErro={motivosErro.perfil}
            tentarNovamente={() => void recarregarGrupo('perfil')}
            temperaturaTemEfeito={temperaturaTemEfeito}
            onSalvo={valor => registrarSalvo('perfil', valor)}
          />
        </TabsContent>

        <TabsContent value="tarefas" className="space-y-4">
          <InstrucaoReescritaIaCard
            instrucao={instrucaoReescrita}
            onChange={setInstrucaoReescrita}
            onSalvo={valor => registrarSalvo('reescrita', valor)}
            podeSalvar={estados.reescrita === 'pronto' || motivosErro.reescrita === 'valor_invalido'}
            estadoLeitura={(
              <EstadoLeituraConfiguracaoIa estado={estados.reescrita} motivoErro={motivosErro.reescrita} nome="a instrução de reescrita" avisoValorInvalido="A instrução salva está em formato inválido e o padrão está em uso. Revise e salve novamente." tentarNovamente={() => void recarregarGrupo('reescrita')} />
            )}
          />
          <InstrucoesFigurasIaCard
            instrucoes={instrucoesFiguras}
            onChange={setInstrucoesFiguras}
            onSalvo={valor => registrarSalvo('figuras', valor)}
            // Valor salvo ilegível pode ser substituído; falha de leitura não.
            podeSalvar={estados.figuras === 'pronto' || motivosErro.figuras === 'valor_invalido'}
            estadoLeitura={(
              <EstadoLeituraConfiguracaoIa estado={estados.figuras} motivoErro={motivosErro.figuras} nome="as instruções de figuras" avisoValorInvalido="As instruções salvas estão em formato inválido e os padrões estão em uso. Revise e salve novamente." tentarNovamente={() => void recarregarGrupo('figuras')} />
            )}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
};
