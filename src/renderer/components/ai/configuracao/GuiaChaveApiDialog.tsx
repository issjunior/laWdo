import { ExternalLink } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { CamposProvedorIa } from '@/hooks/useConfiguracoesIa';

interface Props {
  aberto: boolean;
  onOpenChange: (aberto: boolean) => void;
  provedor: CamposProvedorIa['provedor'];
}

function LinkExterno({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary underline underline-offset-2 hover:text-primary/80">
      {children}
      <ExternalLink size={12} aria-hidden="true" />
    </a>
  );
}

export function GuiaChaveApiDialog({ aberto, onOpenChange, provedor }: Props) {
  const gemini = provedor === 'gemini';
  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Como obter sua chave de API</DialogTitle>
          <DialogDescription>Passo a passo para o {gemini ? 'Google Gemini' : 'Groq'}.</DialogDescription>
        </DialogHeader>
        <ol className="ml-4 list-decimal space-y-2 text-sm text-muted-foreground">
          {gemini ? (
            <>
              <li>Acesse <LinkExterno href="https://aistudio.google.com/apikey">aistudio.google.com/apikey</LinkExterno></li>
              <li>Faça login com seu email institucional <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">@policiacientifica.pr.gov.br</code></li>
              <li>Clique em <strong>&quot;Criar chave de API&quot;</strong> (ou &quot;Create API Key&quot;)</li>
            </>
          ) : (
            <>
              <li>Acesse <LinkExterno href="https://console.groq.com/keys">console.groq.com/keys</LinkExterno></li>
              <li>Crie uma conta gratuita ou faça login</li>
              <li>Clique em <strong>&quot;Create API Key&quot;</strong></li>
            </>
          )}
          <li>Copie a chave gerada e cole no campo <em>&quot;Chave de API&quot;</em></li>
        </ol>
        <p className="text-xs text-muted-foreground">
          {gemini ? (
            <><strong>Cota gratuita:</strong> não use com dados periciais reais; veja o aviso na aba Privacidade.</>
          ) : (
            <><strong>Uso gratuito:</strong> a Groq oferece créditos gratuitos para desenvolvedores. Verifique os limites em <LinkExterno href="https://groq.com/pricing">groq.com/pricing</LinkExterno>.</>
          )}
        </p>
      </DialogContent>
    </Dialog>
  );
}
