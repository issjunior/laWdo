import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CampoSegredo } from '@/components/ui/campo-segredo';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/forms/form';
import { AlertTriangle, CheckCircle2, CircleDashed, Info, KeyRound, Loader2, Lock, Save, ShieldCheck, Trash2, User } from 'lucide-react';
import { criarCredenciaisProxySchema, type CredenciaisProxyFormValues } from '@/lib/validators/rede.schema';
import type { DesafioProxyRede, EstadoProxyRede } from '@shared/types/rede.types';

const VAZIO: CredenciaisProxyFormValues = { usuario: '', senha: '' };

function ehDesafio(valor: unknown): valor is DesafioProxyRede {
  if (typeof valor !== 'object' || valor === null) return false;
  const desafio = valor as Record<string, unknown>;
  return typeof desafio.esquema === 'string' && typeof desafio.host === 'string' && typeof desafio.porta === 'number' && typeof desafio.realm === 'string' && typeof desafio.registradoEm === 'string';
}

function ehEstadoProxy(valor: unknown): valor is EstadoProxyRede {
  if (typeof valor !== 'object' || valor === null) return false;
  const estado = valor as Record<string, unknown>;
  if (typeof estado.credenciaisConfiguradas !== 'boolean' || typeof estado.credenciaisRecusadas !== 'boolean' || typeof estado.protegida !== 'boolean') return false;
  if (estado.usuario !== undefined && typeof estado.usuario !== 'string') return false;
  return estado.ultimoDesafio === undefined || ehDesafio(estado.ultimoDesafio);
}

function descreverDesafio(desafio: DesafioProxyRede): string {
  const esquema = desafio.esquema.toLowerCase();
  const formato = esquema === 'ntlm' || esquema === 'negotiate' ? ' Use o formato DOMINIO\\usuario.' : '';
  return `Último pedido de autenticação: proxy ${desafio.host}:${desafio.porta}, método ${desafio.esquema}.${formato}`;
}

export function CredenciaisProxyForm() {
  const [estado, setEstado] = useState<EstadoProxyRede | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [removendo, setRemovendo] = useState(false);
  const [confirmarRemocao, setConfirmarRemocao] = useState(false);
  const form = useForm<CredenciaisProxyFormValues>({
    resolver: zodResolver(criarCredenciaisProxySchema(estado?.usuario)),
    defaultValues: VAZIO,
  });
  const ocupado = carregando || salvando || removendo;
  const usuarioDigitado = form.watch('usuario').trim();
  const senhaSalva = Boolean(estado?.credenciaisConfiguradas) && usuarioDigitado === estado?.usuario;

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const resposta = await window.ipcAPI.rede.estadoProxy();
      if (resposta.success && ehEstadoProxy(resposta.data)) {
        setEstado(resposta.data);
        form.reset({ usuario: resposta.data.usuario ?? '', senha: '' });
      } else {
        toast.error(resposta.error ?? 'Não foi possível consultar as credenciais do proxy.');
      }
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : 'Erro inesperado ao consultar o proxy.');
    } finally {
      setCarregando(false);
    }
  }, [form]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const salvar = async (valores: CredenciaisProxyFormValues) => {
    setSalvando(true);
    try {
      const resposta = await window.ipcAPI.rede.salvarCredenciaisProxy(valores.usuario, valores.senha);
      if (!resposta.success || !ehEstadoProxy(resposta.data)) {
        toast.error(resposta.error ?? 'Não foi possível salvar as credenciais do proxy.');
        return;
      }
      setEstado(resposta.data);
      form.reset({ usuario: valores.usuario, senha: '' });
      toast.success('Credenciais do proxy salvas. A verificação de atualizações passa a usá-las.');
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : 'Erro inesperado ao salvar as credenciais.');
    } finally {
      setSalvando(false);
    }
  };

  const remover = async () => {
    setRemovendo(true);
    try {
      const resposta = await window.ipcAPI.rede.removerCredenciaisProxy();
      if (!resposta.success || !ehEstadoProxy(resposta.data)) {
        toast.error(resposta.error ?? 'Não foi possível remover as credenciais do proxy.');
        return;
      }
      setEstado(resposta.data);
      form.reset(VAZIO);
      toast.success('Credenciais do proxy removidas.');
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : 'Erro inesperado ao remover as credenciais.');
    } finally {
      setRemovendo(false);
    }
  };

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-4 space-y-0">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border bg-primary/10 text-primary">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <CardTitle className="text-lg">Credenciais</CardTitle>
            <CardDescription>Usadas para verificar atualizações, consultar a IA e acessar o Google Drive.</CardDescription>
          </div>
        </div>
        {carregando && !estado && <Skeleton className="h-6 w-28" />}
        {estado && (
          <Badge variant={estado.credenciaisConfiguradas ? 'secondary' : 'outline'} className="gap-1.5 py-1">
            {estado.credenciaisConfiguradas
              ? <CheckCircle2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              : <CircleDashed className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />}
            {estado.credenciaisConfiguradas ? 'Configurada' : 'Não configurada'}
          </Badge>
        )}
      </CardHeader>
      <Separator />
      <Form {...form}>
        <form onSubmit={form.handleSubmit(salvar)}>
          <CardContent className="space-y-4 pt-6">
            {estado?.credenciaisRecusadas && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Credenciais recusadas</AlertTitle>
                <AlertDescription>O proxy recusou as credenciais salvas. Confira usuário e senha ou procure o suporte de TI.</AlertDescription>
              </Alert>
            )}
            {estado?.ultimoDesafio && (
              <Alert role="status" className="bg-muted/50">
                <Info className="h-4 w-4" />
                <AlertDescription>{descreverDesafio(estado.ultimoDesafio)}</AlertDescription>
              </Alert>
            )}
            <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
              <FormField
                control={form.control}
                name="usuario"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Usuário do proxy</FormLabel>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                      <FormControl>
                        <Input {...field} className="pl-9" autoComplete="off" disabled={ocupado} placeholder="usuario ou DOMINIO\usuario" />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="senha"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Senha do proxy</FormLabel>
                    <FormControl>
                      <CampoSegredo
                        {...field}
                        salva={senhaSalva}
                        protegida={estado?.protegida ?? false}
                        icone={<Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />}
                        className="pl-9"
                        disabled={ocupado}
                        placeholder="Digite a senha"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </CardContent>
          <CardFooter className="flex-wrap justify-between gap-3 rounded-b-lg border-t bg-muted/40 py-4">
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              Guardadas criptografadas neste computador até serem alteradas ou removidas.
            </p>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {estado?.credenciaisConfiguradas && (
                <Button type="button" variant="outline" disabled={ocupado} onClick={() => setConfirmarRemocao(true)}>
                  {removendo ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}Remover credenciais
                </Button>
              )}
              <Button type="submit" disabled={ocupado}>
                {salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Salvar credenciais
              </Button>
            </div>
          </CardFooter>
        </form>
      </Form>
      <AlertDialog open={confirmarRemocao} onOpenChange={setConfirmarRemocao}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover credenciais do proxy?</AlertDialogTitle>
            <AlertDialogDescription>Em redes que exigem autenticação, atualizações, IA e Google Drive deixam de conectar até novas credenciais serem salvas.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => void remover()}>Remover</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
