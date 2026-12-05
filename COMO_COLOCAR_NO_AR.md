# Como colocar o Talklith no ar (produção)

Este guia leva o app para um servidor com domínio próprio, HTTPS, e-mail, pagamentos, alertas e backup. Tudo roda num servidor só, com Docker, pelo arquivo `docker-compose.prod.yml`:

| Serviço | O que faz |
|---|---|
| `caddy` | Recebe o tráfego, emite e renova o certificado HTTPS sozinho e recusa uploads acima de 25 MB |
| `app` | O site (Next.js) |
| `worker` | A análise de áudio (Whisper, VAD, pitch) e o feedback de conteúdo |
| `db` | O banco PostgreSQL |
| `backup` | Uma cópia do banco por dia, guardada por 14 dias |

## 1. O que você precisa antes

1. **Um servidor (VPS) Linux** com pelo menos **4 vCPUs e 8 GB de RAM**, de preferência com CPU dedicada (o Whisper usa a CPU inteira durante cada análise). Hetzner, DigitalOcean, Vultr e similares servem; em geral custa algumas dezenas de dólares por mês. Escolha um datacenter nos EUA, onde estão os clientes.
2. **Um domínio** (por exemplo `talklith.com`).
3. **Conta no Resend** (https://resend.com) para os e-mails de confirmação e de senha.
4. **Chave paga do Gemini** no Google AI Studio, com faturamento ativado. No plano gratuito o Google pode usar o conteúdo para melhorar os produtos dele, e o limite de requisições é baixo. Em AI Studio, defina também um **limite de gasto do projeto** (Project spend cap), por exemplo US$ 50 por mês.
5. **Stripe** (ou Paddle, se o Stripe não aceitar sua empresa). Faça todo o teste em modo de teste antes de usar as chaves reais.
6. **Um canal de alertas**: um "incoming webhook" do Slack ou do Discord (é uma URL).
7. **UptimeRobot** (gratuito) ou similar, para avisar se o site cair.

## 2. Apontar o domínio

No painel do seu domínio, crie um registro **A** para `talklith.com` (e outro para `www`) com o IP do servidor. Espere alguns minutos até propagar.

## 3. Preparar o servidor

Entre no servidor por SSH e rode:

```
curl -fsSL https://get.docker.com | sh
git clone https://github.com/SEU-USUARIO/talklith.git
cd talklith
cp deploy/production.env.example .env
```

Abra o `.env` (por exemplo com `nano .env`) e preencha:

- `DOMAIN` e `NEXTAUTH_URL` com o seu domínio;
- `NEXTAUTH_SECRET`: gere com `openssl rand -base64 48`;
- `POSTGRES_PASSWORD`: gere com `openssl rand -hex 24`;
- `GEMINI_API_KEY`, `RESEND_API_KEY`, `EMAIL_FROM` (um endereço do seu domínio verificado no Resend);
- `ALERT_WEBHOOK_URL` (Slack ou Discord).

Deixe o Stripe vazio por enquanto.

## 4. Subir

```
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml logs -f app worker
```

- A primeira vez leva de 10 a 20 minutos (montagem da imagem).
- Pronto quando aparecer `Ready` no `app` e `Talklith worker started.` no `worker`.
- Abra `https://seu-dominio`. O certificado HTTPS é emitido sozinho na primeira visita.
- A **primeira análise** demora alguns minutos, porque o worker baixa o modelo de transcrição (cerca de 1,6 GB). As seguintes levam por volta de 1 minuto.

## 5. E-mail (Resend)

No Resend, adicione o seu domínio e crie os registros DNS que ele mostra (SPF, DKIM). Com `RESEND_API_KEY` preenchido:

- cada conta nova recebe um link de confirmação;
- a análise só é liberada depois de confirmar (o usuário pode gravar antes; a gravação fica na aba enquanto ele confirma);
- "Esqueci a senha" passa a funcionar.

## 6. Pagamentos (Stripe)

1. Em modo de teste, coloque `STRIPE_SECRET_KEY=sk_test_...` no `.env` e rode:
   ```
   docker compose -f docker-compose.prod.yml up -d
   docker compose -f docker-compose.prod.yml exec app npm run stripe:setup -- --webhook-url https://SEU-DOMINIO/api/billing/webhook
   ```
2. Copie para o `.env` as linhas que ele imprime: `STRIPE_PRICE_ID`, `STRIPE_PORTAL_CONFIGURATION` e `STRIPE_WEBHOOK_SECRET`. Reinicie com `docker compose -f docker-compose.prod.yml up -d`.
3. Teste a compra com o cartão `4242 4242 4242 4242`, depois o cancelamento em Settings > Manage subscription.
4. Para cobrar de verdade, repita os passos 1 e 2 com a chave `sk_live_...`. Faça uma compra real com o seu cartão e reembolse pelo painel do Stripe.
5. Impostos: antes de vender em escala, fale com um contador sobre sales tax nos EUA. O Stripe Tax pode calcular (`STRIPE_AUTOMATIC_TAX=true` depois de configurado).

## 7. Monitoramento e alertas

- **Site no ar:** no UptimeRobot, crie um monitor HTTP para `https://SEU-DOMINIO/api/health` a cada 5 minutos. Ele responde 200 quando o banco responde, o worker deu sinal de vida nos últimos 3 minutos e nenhuma gravação está esperando há mais de 10 minutos; senão, 503.
- **Alertas no Slack/Discord** (no máximo um por tipo a cada 15 minutos): análise que falhou por erro nosso, erro da IA, gasto diário da IA chegando a 80% e a 100%, erro no webhook do Stripe, erro de API e falha de backup.
- **Limite de gasto da IA:** `LLM_DAILY_BUDGET_USD` (padrão US$ 10 por dia). Ao chegar no limite, o feedback de conteúdo pausa até meia-noite UTC: o usuário recebe as medidas de voz e a análise volta para o saldo dele. Cada análise custa por volta de meio centavo de dólar.

## 8. Backup

- O serviço `backup` faz uma cópia do banco por dia e guarda 14 dias (`BACKUP_KEEP_DAYS`). Veja com:
  `docker compose -f docker-compose.prod.yml exec backup ls -lh /backups`
- Essas cópias ficam no mesmo servidor. **Ative também o backup ou snapshot automático do seu provedor**, que protege se o servidor inteiro se perder.
- **Teste a restauração uma vez** antes do lançamento:
  ```
  docker compose -f docker-compose.prod.yml stop app worker
  docker compose -f docker-compose.prod.yml exec backup sh /deploy/restore.sh /backups/NOME-DO-ARQUIVO.dump
  docker compose -f docker-compose.prod.yml start app worker
  ```
- As gravações não entram no backup de propósito: elas são apagadas em 24 horas.

## 9. Acompanhar o negócio

- **Funil** (visitas → cadastros → 1ª resposta → 2ª tentativa → limite → checkout → assinatura), com a origem do tráfego:
  `docker compose -f docker-compose.prod.yml exec app npm run funnel:report -- --days 30`
- **Qualidade do feedback** (os 👍/👎 dos relatórios):
  `docker compose -f docker-compose.prod.yml exec app npm run feedback:report`
- Para saber de onde vem cada cadastro, use links com `?utm_source=` nos seus posts e anúncios, por exemplo `https://talklith.com/?utm_source=reddit`.
- **Dar Pro a você ou a um testador, sem cobrança** (a pessoa cria a conta antes):
  `docker compose -f docker-compose.prod.yml exec app npm run admin:grant-pro -- email@exemplo.com 366`
  São 366 dias (o máximo) com as 30 análises do Pro. Quando acabarem, rode de novo para zerar o contador. Para tirar: `... -- email@exemplo.com --revoke`. Não aumente `PRO_MONTHLY_ANALYSES` em produção só para isso: muda o plano de todos os clientes.

## 10. Atualizar o app

```
cd talklith
git pull
docker compose -f docker-compose.prod.yml up -d --build
```

As migrações do banco rodam sozinhas na subida.

## Antes de anunciar

- [ ] Termos e Política de Privacidade com o nome da empresa, contato e política de reembolso, revisados por um advogado. Peça para olhar a medição de contato visual (lei de biometria de Illinois, BIPA).
- [ ] Gemini no plano pago, com limite de gasto no AI Studio.
- [ ] E-mail de confirmação chegando (confira o spam com Gmail e Outlook).
- [ ] Compra real e cancelamento testados com chaves `live`.
- [ ] Monitor de `/api/health` e canal de alertas funcionando (pare o worker por 5 minutos para ver o alerta chegar).
- [ ] Restauração do backup testada.

## O que não foi testado aqui

O ambiente onde o app foi desenvolvido não roda Docker. O Caddy foi testado à parte com o app (página, `/api/health` e a recusa de um upload de 30 MB com 413), mas a emissão do certificado HTTPS, o `docker-compose.prod.yml` completo e o script de backup só vão rodar de verdade no servidor. Siga os passos 4, 7 e 8 com atenção na primeira vez.
