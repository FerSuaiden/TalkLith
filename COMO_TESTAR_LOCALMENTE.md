# Como testar o Talklith no seu computador (localhost)

Funciona em Windows, Mac e Linux. Você só precisa instalar o Docker; o banco de dados, a análise de áudio (Python) e o app sobem juntos.

## 1. Instalar o Docker Desktop

Baixe em https://www.docker.com/products/docker-desktop/ e abra o programa uma vez. Ele precisa estar aberto sempre que você for usar o Talklith.

- **Memória:** reserve pelo menos 4 GB para o Docker (Settings > Resources). O modelo de transcrição precisa de uns 2 GB.

## 2. Preparar a pasta

1. Descompacte o `talklith-completo.zip`.
2. Abra um terminal dentro da pasta `Talklith`. No Windows, use o PowerShell; no Mac, o Terminal.
3. Crie o arquivo de configuração a partir do exemplo:
   - Mac/Linux: `cp .env.example .env`
   - Windows (PowerShell): `copy .env.example .env`
4. Abra o `.env` num editor de texto e preencha três linhas:
   ```
   NEXTAUTH_SECRET=qualquer-texto-aleatorio-com-pelo-menos-32-caracteres-1234567890
   GEMINI_API_KEY=sua-chave-do-gemini
   FREE_LIFETIME_ANALYSES=100
   ```
   - A última linha libera 100 análises gratuitas, em qualquer pergunta, para vocês testarem. O padrão do produto é o plano grátis de verdade: **uma pergunta, respondida duas vezes**. Para testar exatamente o que um cliente novo vê, apague essa linha (ou use `FREE_LIFETIME_ANALYSES=2`).
   - As outras linhas podem ficar como estão. Não envie esse arquivo para ninguém, porque ele contém a sua chave.

## 3. Subir o app

No terminal, dentro da pasta `Talklith`:

```
docker compose --profile full up --build
```

- A primeira vez demora de 5 a 15 minutos, porque o Docker monta a imagem.
- Está pronto quando aparecer `Ready` e `Talklith worker started.`.
- Deixe o terminal aberto. Para desligar, aperte `Ctrl + C`; para religar depois, rode o mesmo comando (as próximas vezes são rápidas).

## 4. Usar

1. Abra **http://localhost:3000** no Chrome ou no Edge. Use `localhost`, não `127.0.0.1`.
2. Crie uma conta em **Start free**. A tela inicial (Home) já mostra a primeira pergunta; clique em **Start my first practice**.
   - Se você já tinha uma conta, aparece uma vez a tela para aceitar os termos atualizados (a política de privacidade mudou).
   - Sem e-mail configurado (o normal no seu computador), não é preciso confirmar o e-mail. No servidor de produção, com o Resend, a confirmação passa a ser exigida antes da análise.
3. Teste pelo menu lateral:
   - **Practice:** as perguntas de entrevista (1, 2, 3) e os outros exercícios. Escolha "Camera + audio" e deixe "Measure eye contact" ligado.
   - **Read & explain:** sorteie um tema, leia por 5 minutos e explique.
   - **Progress:** a lista de sessões (Sessions) e os gráficos (Trends).
   - **No relatório:** "Compared with last time" mostra o que passou a passar ("Now passing") quando você responde a mesma pergunta de novo, e o botão **Show me the follow-up** mostra a pergunta que um entrevistador provavelmente faria em seguida.
   - **Uma conta de teste com Pro e praticamente sem limite:** crie a conta normalmente e, com o app ligado, rode num segundo terminal:
     `docker compose --profile full exec app npm run admin:grant-pro -- seu-email@exemplo.com 366`
     - A conta passa a ter Pro por 366 dias (o máximo), sem cobrança e sem mexer nas outras contas. Libera todas as perguntas, "Questions for your job" (colar uma vaga e receber as perguntas dela) e as perguntas de acompanhamento.
     - O Pro tem 30 análises por período. **Quando acabarem, rode o mesmo comando de novo:** ele começa um período novo, com o contador zerado.
     - Para ter mais análises por vez no seu computador, ponha `PRO_MONTHLY_ANALYSES=200` (o máximo) no `.env` e reinicie o app. Isso vale para todas as contas Pro daquele ambiente: não use no servidor de produção, porque muda o plano de quem paga.
     - Para tirar o Pro: `... admin:grant-pro -- seu-email@exemplo.com --revoke`.
   - Em cada relatório há polegares (👍/👎) no foco, nos momentos, no checklist, na reescrita e na pergunta de acompanhamento. Peça para quem testar clicar neles; depois, com o app ligado, rode num segundo terminal `docker compose --profile full exec app npm run feedback:report` para ver o que foi útil ou errado.
   - `docker compose --profile full exec app npm run funnel:report` mostra o funil: cadastros, primeira resposta, segunda tentativa, quem bateu no limite do grátis e quem abriu o checkout.
4. **A primeira análise demora mais**, uns 2 a 4 minutos, porque o worker baixa o modelo de transcrição (cerca de 1,6 GB). As seguintes levam de 30 s a 2 min, dependendo do seu computador.

## 5. Testar pagamentos (opcional, modo de teste do Stripe; nenhum dinheiro real)

1. Crie uma conta grátis em https://dashboard.stripe.com e deixe o modo **Test** ligado.
2. Em Developers > API keys, copie a **Secret key** (`sk_test_...`) para `STRIPE_SECRET_KEY` no `.env`.
3. No terminal, dentro da pasta `Talklith` (precisa de Node 20+ instalado; se não tiver, peça que eu explique outro caminho):
   `npm ci` e depois `npm run stripe:setup`. Copie as linhas `STRIPE_PRICE_ID` e `STRIPE_PORTAL_CONFIGURATION` que ele imprime para o `.env`.
4. Instale o Stripe CLI (https://docs.stripe.com/stripe-cli) e rode o comando `stripe listen ...` que está no README, seção "Payments with Stripe". Copie o `whsec_...` para `STRIPE_WEBHOOK_SECRET`.
5. Reinicie o app. Em **Settings**, clique em **Upgrade to Pro** e pague com o cartão de teste `4242 4242 4242 4242`, qualquer data futura e qualquer CVC.

## 6. Esqueci a senha (sem e-mail configurado)

Coloque `EMAIL_LOG_LINKS=true` no `.env`. O link de redefinição aparece no terminal, numa linha `[email not configured]`.

## 7. Colocar no ar

Quando quiser publicar, siga o `COMO_COLOCAR_NO_AR.md`.

## 8. Outras pessoas

- **No mesmo computador:** cada pessoa cria a própria conta em Sign up.
- **Em outro computador:** o navegador só libera câmera e microfone em `localhost` ou HTTPS. Abrir pelo IP da sua rede não funciona para gravar. Para isso dá para usar um túnel gratuito (Cloudflare Tunnel); peça que eu explico.

## Se algo der errado

- **"AI analysis is not available":** a chave do Gemini não foi lida. Confira o `.env` e reinicie (`Ctrl + C` e o comando de novo).
- **A análise falha:** veja as mensagens no terminal, nas linhas que começam com `worker-1`, e me mande o texto.
- **Começar do zero:** `docker compose --profile full down -v` apaga o banco e as gravações locais.
