import { Globe } from 'lucide-react';
import { CredenciaisProxyForm } from '@/components/rede/CredenciaisProxyForm';

export function ProxyRedePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold"><Globe className="h-6 w-6 text-primary" aria-hidden="true" />Proxy da rede</h1>
        <p className="text-muted-foreground">Necessário apenas em redes cujo proxy pede usuário e senha, como redes institucionais.</p>
      </div>
      <CredenciaisProxyForm />
    </div>
  );
}
