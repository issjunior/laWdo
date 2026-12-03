import { z } from 'zod';

export const credenciaisProxySchema = z.object({
  usuario: z.string().trim().min(1, 'Informe o usuário do proxy').max(256, 'Usuário muito longo'),
  senha: z.string().min(1, 'Informe a senha do proxy').max(1024, 'Senha muito longa'),
});

export type CredenciaisProxyFormValues = z.infer<typeof credenciaisProxySchema>;
