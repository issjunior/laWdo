import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/forms/form';
import { AlertTriangle, Loader2, Network, Trash2 } from 'lucide-react';
import { credenciaisProxySchema, type CredenciaisProxyFormValues } from '@/lib/validators/rede.schema';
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
  if (typeof estado.credenciaisConfiguradas !== 'boolean' || typeof estado.credenciaisRecusadas !== 'boolean') return false;
  return estado.ultimoDesafio === undefined || ehDesafio(estado.ultimoDesafio);
}

function descreverDesafio(desafio: DesafioProxyRede): string {
  const esquema = desafio.esquema.toLowerCase();
  const formato = esquema === 'ntlm' || esquema === 'negotiate' ? ' Use o formato DOMINIO\\usuario.' : '';
  return `Último pedido de autenticação: proxy ${desafio.host}:${desafio.porta}, método ${desafio.esquema}.${formato}`;
}

export function CredenciaisProxyCard() {
  const [estado, setEstado] = useState<EstadoProxyRede | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [removendo, setRemovendo] = useState(false);
  const form = useForm<CredenciaisProxyFormValues>({
    resolver: zodResolver(credenciaisProxySchema),
    defaultValues: VAZIO,
  });
  const ocupado = carregando || salvando || removendo;

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const resposta = await window.ipcAPI.rede.estadoProxy();
      if (resposta.success && ehEstadoProxy(resposta.data)) setEstado(resposta.data);
      else toast.error(resposta.error ?? 'Não foi possível consultar as credenciais do proxy.');
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : 'Erro inesperado ao consultar o proxy.');
    } finally {
      setCarregando(false);
    }
  }, []);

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
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-4">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-lg"><Network className="h-5 w-5 text-primary" />Proxy da rede</CardTitle>
          <CardDescription>Usadas quando o proxy da rede pede autenticação para verificar atualizações, consultar a IA e acessar o Google Drive. Ficam guardadas criptografadas neste computador até serem alteradas ou removidas.</CardDescription>
        </div>
        {estado && <Badge variant={estado.credenciaisConfiguradas ? 'secondary' : 'outline'}>{estado.credenciaisConfiguradas ? 'Configurada' : 'Não configurada'}</Badge>}
      </CardHeader>
      <CardContent className="space-y-4">
        {estado?.credenciaisRecusadas && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Credenciais recusadas</AlertTitle>
            <AlertDescription>O proxy recusou as credenciais salvas. Confira usuário e senha ou procure o suporte de TI.</AlertDescription>
          </Alert>
        )}
        {estado?.ultimoDesafio && <p className="text-sm text-muted-foreground">{descreverDesafio(estado.ultimoDesafio)}</p>}
        <Form {...form}>
          <form onSubmit={form.handleSubmit(salvar)} className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FormField
              control={form.control}
              name="usuario"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Usuário do proxy</FormLabel>
                  <FormControl>
                    <Input {...field} autoComplete="off" disabled={ocupado} placeholder="usuario ou DOMINIO\usuario" />
                  </FormControl>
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
                    <Input {...field} type="password" autoComplete="new-password" disabled={ocupado} placeholder={estado?.credenciaisConfiguradas ? 'Informe a senha para substituir' : ''} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex flex-wrap items-center gap-2 md:col-span-2">
              <Button type="submit" disabled={ocupado}>
                {salvando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Salvar credenciais
              </Button>
              {estado?.credenciaisConfiguradas && (
                <Button type="button" variant="outline" disabled={ocupado} onClick={() => void remover()}>
                  {removendo ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}Remover credenciais
                </Button>
              )}
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
