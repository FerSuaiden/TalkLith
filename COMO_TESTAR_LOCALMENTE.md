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
   - A última linha libera 100 análises gratuitas para vocês testarem; o padrão do produto é 2.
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
2. Crie uma conta em **Sign up**.
3. Teste:
   - **Practice studio:** exercícios de entrevista. Escolha "Camera + audio" e deixe "Measure eye contact" ligado.
   - **Read & explain:** sorteie um tema, leia por 5 minutos e explique.
4. **A primeira análise demora mais**, uns 2 a 4 minutos, porque o worker baixa o modelo de transcrição (cerca de 1,6 GB). As seguintes levam de 30 s a 2 min, dependendo do seu computador.

## 5. Outras pessoas

- **No mesmo computador:** cada pessoa cria a própria conta em Sign up.
- **Em outro computador:** o navegador só libera câmera e microfone em `localhost` ou HTTPS. Abrir pelo IP da sua rede não funciona para gravar. Para isso dá para usar um túnel gratuito (Cloudflare Tunnel); peça que eu explico.

## Se algo der errado

- **"AI analysis is not available":** a chave do Gemini não foi lida. Confira o `.env` e reinicie (`Ctrl + C` e o comando de novo).
- **A análise falha:** veja as mensagens no terminal, nas linhas que começam com `worker-1`, e me mande o texto.
- **Começar do zero:** `docker compose --profile full down -v` apaga o banco e as gravações locais.
