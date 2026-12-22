import { useState, type ReactNode } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { AlertTriangle, BookOpen, CheckCircle, Loader2, Save, ShieldCheck, Square, Trash2 } from 'lucide-react';
import { CapacidadesModeloIa } from '@/components/ai/CapacidadesModeloIa';
import { EstadoLeituraConfiguracaoIa } from '@/components/ai/configuracao/EstadoLeituraConfiguracaoIa';
import { GuiaChaveApiDialog } from '@/components/ai/configuracao/GuiaChaveApiDialog';
import type { useConexaoProvedorIa } from '@/components/ai/configuracao/useConexaoProvedorIa';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/forms/form';
import { BotaoConfigurarProxy } from '@/components/rede/BotaoConfigurarProxy';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CampoSegredo } from '@/components/ui/campo-segredo';
import { Card, CardContent } from '@/components/ui/card';
import { OpcaoCartao } from '@/components/ui/opcao-cartao';
import { RadioGroup } from '@/components/ui/radio-group';
import type { CamposProvedorIa, EstadoCarregamentoIa, MotivoErroCarregamentoIa } from '@/hooks/useConfiguracoesIa';
import { opcoesModelosIa } from '@shared/catalogos/modelos-ia.catalogo';

interface Props {
  form: UseFormReturn<CamposProvedorIa>;
  conexao: ReturnType<typeof useConexaoProvedorIa>;
  estado: EstadoCarregamentoIa;
  motivoErro: MotivoErroCarregamentoIa | null;
  tentarNovamente: () => void;
  chavesConfiguradas: { groq: boolean; gemini: boolean };
  chavesProtegidas: boolean;
}

const formatarTempoTeste = (segundos: number): string => {
  const minutos = Math.floor(segundos / 60);
  return `${String(minutos).padStart(2, '0')}:${String(segundos % 60).padStart(2, '0')}`;
};

function Etapa({ numero, titulo, ultima = false, children }: { numero: number; titulo: string; ultima?: boolean; children: ReactNode }) {
  return (
    <li className={`relative pl-10 ${ultima ? '' : 'pb-6'}`}>
      {!ultima && <span aria-hidden="true" className="absolute bottom-1 left-3 top-7 w-px bg-border" />}
      <span aria-hidden="true" className="absolute left-0 top-0 flex h-6 w-6 items-center justify-center rounded-full border border-primary text-xs font-semibold text-primary">{numero}</span>
      <h2 className="mb-2 text-sm font-semibold leading-6">{titulo}</h2>
      {children}
    </li>
  );
}

export function SecaoConexaoIa({ form, conexao, estado, motivoErro, tentarNovamente, chavesConfiguradas, chavesProtegidas }: Props) {
  const [confirmarRemocaoChave, setConfirmarRemocaoChave] = useState(false);
  const [guiaChaveAberto, setGuiaChaveAberto] = useState(false);
  const { salvando, testando, erro, resultadoTeste, tempoTesteSegundos } = conexao;

  const provedor = form.watch('provedor');
  const gemini = provedor === 'gemini';
  const provedorNome = gemini ? 'Gemini' : 'Groq';
  const modeloCampo = gemini ? 'modeloGemini' as const : 'modeloGroq' as const;
  const chaveCampo = gemini ? 'apiKeyGemini' as const : 'apiKeyGroq' as const;
  const chaveAtual = form.watch(chaveCampo);
  const chaveConfigurada = gemini ? chavesConfiguradas.gemini : chavesConfiguradas.groq;

  return (
    <Card>
      <CardContent className="space-y-5 p-6">
        <Alert>
          <ShieldCheck className="h-4 w-4" />
          <AlertDescription>
            Use a conta institucional. Na cota gratuita, o Google pode usar o conteúdo enviado; confirme o faturamento ativo antes de enviar dados reais.
          </AlertDescription>
        </Alert>
        <EstadoLeituraConfiguracaoIa estado={estado} motivoErro={motivoErro} nome="as configurações do provedor" tentarNovamente={tentarNovamente} />

        <Form {...form}>
          <form onSubmit={conexao.salvar} className="space-y-5">
            <ol>
              <Etapa numero={1} titulo="Provedor">
                <FormField
                  control={form.control}
                  name="provedor"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <RadioGroup
                          aria-label="Provedor de IA"
                          value={field.value}
                          onValueChange={valor => { field.onChange(valor); conexao.descartarTeste(); }}
                          className="sm:grid-cols-2"
                        >
                          <OpcaoCartao value="gemini" titulo="Google Gemini">
                            <span className="text-xs text-muted-foreground">Modelos Gemini</span>
                            <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">Recomendado</Badge>
                          </OpcaoCartao>
                          <OpcaoCartao value="groq" titulo="Groq">
                            <span className="text-xs text-muted-foreground">Modelos GPT-OSS e Qwen</span>
                          </OpcaoCartao>
                        </RadioGroup>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </Etapa>

              <Etapa numero={2} titulo="Modelo">
                <FormField
                  key={modeloCampo}
                  control={form.control}
                  name={modeloCampo}
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <RadioGroup
                          aria-label={`Modelo padrão do ${provedorNome}`}
                          value={field.value}
                          onValueChange={valor => { field.onChange(valor); conexao.descartarTeste(); }}
                          className="grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]"
                        >
                          {opcoesModelosIa(provedor).map(modelo => (
                            <OpcaoCartao key={modelo.id} value={modelo.id} titulo={modelo.rotulo}>
                              {modelo.situacao.length > 0 && <span className="text-xs text-muted-foreground">{modelo.situacao.join(' · ')}</span>}
                              <CapacidadesModeloIa capacidades={modelo.capacidades} />
                            </OpcaoCartao>
                          ))}
                        </RadioGroup>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </Etapa>

              <Etapa numero={3} titulo="Chave de API" ultima>
                <FormField
                  key={chaveCampo}
                  control={form.control}
                  name={chaveCampo}
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <FormLabel>Chave de API — {provedorNome}</FormLabel>
                        <Button type="button" variant="link" size="sm" className="h-auto gap-1.5 p-0" onClick={() => setGuiaChaveAberto(true)}>
                          <BookOpen className="h-4 w-4" />Como obter a chave
                        </Button>
                      </div>
                      <FormControl>
                        <CampoSegredo
                          {...field}
                          value={field.value || ''}
                          onChange={evento => { field.onChange(evento); conexao.descartarTeste(); }}
                          nome="chave"
                          salva={chaveConfigurada}
                          protegida={chavesProtegidas}
                          placeholder={gemini ? 'AIza...' : 'gsk_...'}
                        />
                      </FormControl>
                      {chaveConfigurada && (
                        <Button type="button" variant="outline" size="sm" className="gap-2" disabled={salvando || testando} onClick={() => setConfirmarRemocaoChave(true)}>
                          <Trash2 className="h-4 w-4" />Remover chave
                        </Button>
                      )}
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </Etapa>
            </ol>

            {testando && (
              <Alert className="border-primary/30 bg-primary/5" role="status" aria-live="polite">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <AlertTitle>Testando conexão — {formatarTempoTeste(tempoTesteSegundos)}</AlertTitle>
                <AlertDescription>O provedor está processando uma solicitação mínima. Você pode cancelar quando quiser.</AlertDescription>
              </Alert>
            )}

            {!testando && resultadoTeste && (
              <Alert
                role="status"
                className={resultadoTeste.status === 'success'
                  ? 'border-green-600/30 bg-green-500/5 dark:border-green-500/40 dark:bg-green-500/10'
                  : resultadoTeste.status === 'cancelado'
                    ? 'border-muted-foreground/30 bg-muted/50'
                    : 'border-destructive/40 bg-destructive/5'}
              >
                {resultadoTeste.status === 'success'
                  ? <CheckCircle className="h-4 w-4 text-green-600 dark:text-green-400" />
                  : resultadoTeste.status === 'cancelado'
                    ? <Square className="h-4 w-4 text-muted-foreground" />
                    : <AlertTriangle className="h-4 w-4 text-destructive" />}
                <AlertTitle>{resultadoTeste.title}</AlertTitle>
                <AlertDescription>{resultadoTeste.message}</AlertDescription>
                {resultadoTeste.proxy && <BotaoConfigurarProxy className="mt-2" />}
              </Alert>
            )}

            {erro && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>{erro}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant={testando ? 'destructive' : 'outline'}
                onClick={() => testando ? void conexao.cancelarTeste() : void conexao.testar()}
                disabled={!testando && (estado !== 'pronto' || (!chaveAtual && !chaveConfigurada))}
                className="gap-2"
              >
                {testando ? <Square size={16} /> : <CheckCircle size={16} />}
                {testando ? `Cancelar teste · ${formatarTempoTeste(tempoTesteSegundos)}` : 'Testar Conexão'}
              </Button>
              <Button type="submit" disabled={salvando || testando || estado !== 'pronto'} className="gap-2">
                <Save size={16} />
                {salvando ? 'Salvando...' : 'Salvar Configurações'}
              </Button>
            </div>
          </form>
        </Form>

        <AlertDialog open={confirmarRemocaoChave} onOpenChange={setConfirmarRemocaoChave}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remover a chave do {provedorNome}?</AlertDialogTitle>
              <AlertDialogDescription>O assistente de IA deixa de funcionar com este provedor até uma nova chave ser salva.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => void conexao.removerChave(provedor)}>Remover</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <GuiaChaveApiDialog aberto={guiaChaveAberto} onOpenChange={setGuiaChaveAberto} provedor={provedor} />
      </CardContent>
    </Card>
  );
}
