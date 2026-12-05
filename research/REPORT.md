# Talklith: relatório de experimentos

Atualizado durante a sessão de 27/11/2026. Os scripts estão em `research/scripts/` e os resultados brutos em `research/results/`.
Os dados públicos usados (PodcastFillers, LibriSpeech) servem só para avaliação interna. As anotações do PodcastFillers são de uso não comercial.

## Resumo

A seção "Validação com as gravações do usuário", no fim deste relatório, testa estes resultados com vídeos reais.

| # | Pergunta | Resultado | Decisão para o produto |
|---|---|---|---|
| 1 | A transcrição guarda os "um/uh"? | O Whisper padrão capturou só 4% a 22% deles. Com um prompt cheio de hesitações, o Whisper turbo capturou 86% com o tempo certo. O Gemini Flash-Lite contou 93% (r = 0,93 a 0,95 com a anotação humana), mas os horários que ele lista são incompletos | Usar Whisper turbo com o prompt de hesitações (tem horário de cada palavra). O Gemini serve como alternativa barata só para a contagem. Em 6 respostas de 3 min, a contagem bateu (105 contra 106 anotados), mas num corte de 90 s que terminava no meio de uma frase o Whisper entrou em loop ("uh, uh, uh..." 100 vezes). A correção é usar hotwords em cada janela, sem condicionar no texto anterior, e um filtro de loop |
| 2 | As medidas de voz detectam mudanças reais e ignoram o microfone e o ambiente? | A variação de pitch em semitons acompanhou a entonação achatada (-44%, -68%, -89%) e mudou menos de 1% com ruído, volume baixo, telefone ou codec. As pausas medidas por VAD (Silero) detectaram mudanças de ritmo e pausas inseridas e ficaram estáveis com ruído. O método atual do app (ffmpeg a -35 dB) quebrou: com volume 15 dB mais baixo marcou +94% de "silêncio", e com ruído (SNR 10 dB) não detectou nada | Trocar o ffmpeg silencedetect por VAD. Adotar a variação de pitch em semitons, comparada com a própria pessoa. Não usar a variação de intensidade (caiu 24% a 44% com ruído) |
| 3 | Um modelo de áudio barato percebe a entrega? | O Gemini Flash-Lite praticamente não percebeu fala 100% monótona (nota 2,67 contra 3,00, e só 33% das vezes mais baixa). Errou a velocidade em média por 45 palavras/min e não percebeu as pausas inseridas. Repetindo o mesmo áudio, a nota mudou em 17% a 42% dos casos. O Gemini 3.5 Flash (preliminar, 11 chamadas) percebeu a monotonia total e estimou bem a velocidade, mas também não percebeu as pausas | Não deixar o modelo de linguagem dar nota de voz. A voz é medida por sinal, e o modelo só redige o feedback a partir das medições |
| 4 | Dá para separar a pausa de hesitação (no meio da frase) da pausa natural? | Usando VAD mais a pontuação do Whisper, só 1 das 105 pausas naturais foi marcada como hesitação. Das 72 pausas inseridas no meio de frases, 45 (62%) foram detectadas. Nenhum "um/uh" foi inventado em 24 gravações fluentes | Dá para usar no feedback com momento marcado, de forma conservadora: aponta poucas, mas quase sempre certas |
| 5 | O coach de conteúdo aponta o problema certo? | Testei 12 respostas de entrevista, 9 delas com um defeito plantado. O prompt atual do app acertou o defeito como prioridade em 4 de 9 e, nas respostas boas, priorizou "tire o 'um'". O prompt novo, com checklist de entrevista e ordem de prioridade, acertou 9 de 9 e repetiu a mesma prioridade em 10 de 12 numa segunda rodada. Porém pelo menos 7 das 24 reescritas inventaram fatos (ex.: "eu liderei as entrevistas", "venceu por quinze por cento"). Uma segunda chamada de verificação marcou todas as 7 | Usar o checklist novo. Antes de reescrever, perguntar ao usuário os fatos que faltam e não deixar o modelo inventar |
| 6 | 25 s de fala bastam para medir a pessoa de forma estável? | A variação de pitch entre as duas metades da gravação teve ICC de 0,92 a 0,93. A velocidade de articulação teve 0,75. O número de pausas teve só 0,47 a 0,54, porque depende do texto | Mostrar a variação de pitch e a velocidade como tendência ao longo do tempo. Tratar as pausas como momentos específicos, não como nota da pessoa |
| 7 | Dá para detectar o olhar para a câmera com MediaPipe? | Nas imagens sintéticas, a íris calibrada separou câmera e fora dela (AUC de 0,85 a 0,98). **Na sua webcam real**, "desviou para o lado" (AUC 0,99) e "olhou para o teclado/anotações" (AUC 0,98) funcionaram, mas "câmera × centro da tela" falhou (AUC de 0,27 a 0,65), porque o olho tinha cerca de 15 px de altura | Detectar "desviou o olhar" e "olhou para as anotações". Não prometer "câmera × tela" com webcam comum |

## Experimento 1: hesitações ("um/uh")

**Dados:** 40 trechos de 60 s de 20 episódios de teste do PodcastFillers, com 390 "uh/um" anotados por humanos. A anotação foi feita em regiões onde havia voz mas a transcrição comercial não tinha palavra, então ela pode ter deixado algumas hesitações de fora. Por isso a precisão abaixo é um limite inferior.

| Sistema | Contados / anotados | Correlação por trecho (r) | Erro médio por minuto | Recall com horário (±0,25 s) | Precisão (limite inferior) |
|---|---|---|---|---|---|
| Whisper small.en | 16 / 390 | -0,10 | 9,4 | 4% | 94% |
| Whisper large-v3-turbo | 91 / 379 | 0,23 | 7,7 | 22% | 90% |
| **Whisper turbo + prompt de hesitações** | 370 / 390 | **0,91** | 1,6 | **86%** | 90% |
| Gemini 3.5 Flash-Lite (literal) | 366 / 390 | **0,93** | 1,6 | (listou 208 horários, 92% corretos em ±1,5 s) | n/d |
| Gemini 3.1 Flash-Lite (literal) | 363 / 390 | **0,95** | 1,3 | (listou 272 horários, 92% corretos) | n/d |

O prompt usado é: `Umm, let me think, uh, like, hmm... Okay, so, um, here's what I'm, uh, thinking.`

- **Custo de CPU:** o Whisper turbo com o prompt levou 28 s por minuto de áudio em 8 núcleos (int8). O Gemini Flash-Lite levou cerca de 2 s por minuto de áudio.
- **Tokens:** o Gemini cobra 25 tokens por segundo de áudio, ou seja, 1.500 por minuto. Uma resposta de 3 min dá cerca de 4.500 tokens de entrada.

## Experimento 2: medidas de voz com manipulações controladas

**Dados:** 12 locutores do LibriSpeech test-clean (6 F, 6 M), com cerca de 50 s cada. Para cada locutor gerei variações artificiais.

- **Variações que deveriam mudar a medida:**
  - entonação comprimida a 50%, 25% e 0% (PSOLA)
  - fala 25% mais rápida e 20% mais lenta
  - 6 pausas de 0,9 s no meio das frases
- **Variações que não deveriam mudar a medida:**
  - volume -15 dB
  - ruído rosa com SNR de 20 e 10 dB
  - banda de telefone
  - Opus a 16 kbps

Mudança média em relação ao original (mínimo e máximo entre locutores em `results/exp2_summary.json`):

| Variação | Variação de pitch (DP em st) | Pausas VAD ≥0,5 s (total) | ffmpeg -35 dB (método atual) | DP de intensidade |
|---|---|---|---|---|
| entonação 50% | **-44%** | -2% | +1% | -1% |
| entonação 25% | **-68%** | -2% | +1% | -1% |
| entonação 0% | **-89%** | -2% | +1% | -2% |
| 25% mais rápida | -1% | **-29%** | -25% | -3% |
| 20% mais lenta | -1% | **+35%** | +38% | -5% |
| pausas no meio da frase | 0% | **+78%** (8,8 → 13,8 pausas) | +65% | +96% |
| volume -15 dB | 0% | 0% | **+94% (máx. +432%)** | -2% |
| ruído SNR 20 | 0% | +2% | **-51%** | **-24%** |
| ruído SNR 10 | -1% | +8% | **-100%** | **-44%** |
| telefone | +1% | +1% | +20% | +22% |
| Opus 16k | 0% | -1% | +3% | -3% |

Nos áudios originais, a variação de pitch foi de 1,8 a 5,0 semitons (desvio padrão) e a faixa entre os percentis 10 e 90 foi de 4,6 a 14,2 st. Há muita diferença natural entre pessoas, então o feedback deve comparar a pessoa com ela mesma (linha de base) e com a meta do exercício, e não com um número universal.

## Experimento 3: o modelo de áudio "ouve" a entrega?

Fiz chamadas às cegas, um áudio por chamada, com temperatura 0, usando as 7 variações dos 12 locutores mais uma repetição dos originais.

| Variação | Nota de variação de pitch (1–5) | Nota de ritmo (1–5) | WPM estimado | WPM real | Pausas no meio da frase estimadas |
|---|---|---|---|---|---|
| original | 3,00 | 2,58 | 108 | 148 | 2,0 |
| original (repetição) | 2,92 | 2,33 | 105 | 148 | 2,3 |
| entonação 25% | 2,83 | 2,58 | 103 | 148 | 1,8 |
| entonação 0% (robótica) | 2,67 | 2,17 | 94 | 148 | 2,4 |
| 25% mais rápida | 2,92 | 2,92 | 119 | 185 | 2,3 |
| 20% mais lenta | 3,17 | 2,08 | 81 | 119 | 1,8 |
| pausas no meio da frase | 2,83 | 2,50 | 103 | 135 | 2,6 |

O Gemini 3.5 Flash-Lite percebe a direção do ritmo, mas não percebe monotonia nem pausas, e varia entre chamadas iguais. Os modelos Flash maiores (3.5 a 3.8) responderam 503 (alta demanda) no plano gratuito. Vou tentar de novo mais tarde.

## Experimento 4: pausa de hesitação contra pausa natural

Usei o VAD Silero para achar pausas ≥0,5 s e o Whisper turbo (com o prompt de hesitações) para as palavras e a pontuação. A regra: se a palavra antes da pausa termina em pontuação, a pausa é natural; se não, é uma pausa no meio da frase.

| Áudio | Pausas encontradas | Marcadas como "no meio da frase" |
|---|---|---|
| 12 originais (fala fluente lida) | 105 | 1 |
| 12 com 6 pausas inseridas cada (72 inseridas) | 166 | 45 |

- **Por que algumas passam:** o Whisper às vezes coloca uma vírgula exatamente onde a pessoa pausou, o que esconde a hesitação.
- **Uma tentativa que falhou:** classificar só pelo texto com um modelo de linguagem. O alinhamento dos marcadores falhou, então descartei o resultado.
- **Hesitações inventadas:** o prompt de hesitações não inventou nenhum "um/uh" nas 24 gravações fluentes.

## Experimento 5: coach de conteúdo com defeitos plantados

Escrevi 12 respostas faladas para perguntas comuns de entrevista nos EUA (`data/exp5_answers.json`). Três são boas. As outras nove têm um defeito cada: falta o resultado, não há exemplo concreto, só "nós" e nunca "eu", contexto longo demais, falso fracasso ("sou perfeccionista"), resultado vago, "por que aqui" genérico, história de vida irrelevante e culpar o colega.

Comparei o prompt atual do Talklith (copiado de `analysis/content.ts`) com um prompt novo. O prompt novo tem 9 verificações de entrevista com evidência literal, uma ordem de prioridade, uma correção principal, um exercício de 30 s e uma reescrita só do trecho afetado. Usei o Gemini 3.5 Flash-Lite com temperatura 0, rodando duas vezes.

| | Prompt atual | Prompt novo |
|---|---|---|
| A 1ª recomendação ataca o defeito plantado | 4 de 9 (falta resultado, sem exemplo, contexto longo, história de vida) | **9 de 9** |
| Respostas boas | 1ª recomendação = "reduza os 'um'" (ruído) | Nenhuma verificação falhou; só um "polimento" |
| Mesma prioridade nas duas rodadas | n/d | 10 de 12 |
| Notas da rubrica (boas × com defeito) | 4,9 × 2,8 (separa bem) | n/d |
| Citações literais válidas | 94% | 94% |
| Reescrita com fato inventado (leitura manual) | n/d | pelo menos 7 de 24 |

Exemplos de fatos inventados na reescrita:
- "[Result: The shorter version... won by fifteen percent]"
- "I led the user interviews and analyzed the drop-off data" (na resposta original, tudo era "nós")
- "I scheduled a 1-on-1 meeting..." (na resposta de culpar o colega)

Coachear alguém a dizer numa entrevista algo que não fez é um risco sério. A solução de produto é perguntar antes de reescrever ("O que você fez pessoalmente?", "Qual foi o número?") e reescrever só com o que o usuário informou. Também vale passar uma verificação automática que marca qualquer afirmação da reescrita que não esteja na transcrição nem nas respostas do usuário.

Observação: as respostas foram escritas por mim, sem avaliadores independentes. Isso mostra que o prompt detecta defeitos claros. Não mostra que ele concorda com recrutadores reais.

## Experimento 6: estabilidade da medida

Dividi cada gravação original (cerca de 50 s) em duas metades e comparei os 12 locutores (ICC(1,1)):

| Medida | ICC | Diferença média entre metades | DP entre pessoas |
|---|---|---|---|
| Variação de pitch (DP, st) | **0,92** | 0,33 st | 0,90 st |
| Faixa de pitch p10–p90 (st) | **0,93** | 0,91 st | 2,64 st |
| Velocidade de articulação (palavras/min falando) | 0,75 | 12,8 | 22,2 |
| Tempo total em pausa | 0,54 | 1,7 s | 2,1 s |
| Número de pausas ≥0,5 s | 0,47 | 1,9 | 2,2 |

O WPM total aparece com ICC de 1,0, mas é artefato: dividi as palavras proporcionalmente entre as metades. Desconsidere esse número.

## Experimento 7: olhar para a câmera (só viabilidade)

Usei o MediaPipe Face Landmarker (íris e matriz de pose da cabeça) em Python, em 395 imagens sintéticas MetaHuman 640×480 de um único personagem. O rótulo é o ponto olhado num plano de tela, em cm; o ponto (0,0) parece ser a câmera. A calibração usou a mediana das imagens "olhando para a câmera" como linha de base, simulando um passo de 2 s de "olhe para a câmera".

| Sinal | Câmera × 8–16 cm (AUC) | Câmera × ≥16 cm (AUC) |
|---|---|---|
| Só pose da cabeça | 0,53 | 0,51 |
| **Só íris (calibrada)** | **0,85** | **0,98** |
| Cabeça + íris | 0,68 | 0,79 |

A íris horizontal acompanhou o alvo com r = 0,96. A vertical ficou em r = -0,64, mais fraca por causa das pálpebras, e é justamente o eixo de "olhar para a tela abaixo da câmera". Neste conjunto a cabeça quase não se move, por isso a pose não ajudou. Com pessoas reais, a cabeça também se move, e óculos e iluminação atrapalham. Precisa de validação com gravações reais (roteiro abaixo).

### Experimento 3b: modelo maior (Gemini 3.5 Flash), resultado preliminar

O plano gratuito liberou só 11 chamadas antes do erro 429 (cota diária). Os modelos 3.6, 3.7 e 3.8 Flash e o Gemma 4 seguiram respondendo 503. Então o resultado abaixo vem de 2 a 3 locutores por variação e é indicativo, não conclusivo.

| Variação | Nota de pitch | WPM estimado | WPM real | Pausas no meio da frase estimadas |
|---|---|---|---|---|
| original | 3,33 | 139 | 143 | 1,3 |
| entonação 0% (robótica) | **1,00** | 114 | 127 | 5,5 |
| 25% mais rápida | 3,00 | 152 | 159 | 3,5 |
| 20% mais lenta | 3,00 | 98 | 102 | 2,5 |
| pausas inseridas | 3,50 | 113 | 117 | 1,0 |

O modelo maior percebe a monotonia total e estima bem a velocidade (r = 0,96, erro médio de 10 palavras/min). Continua sem perceber as pausas inseridas, e inventou pausas na versão robótica. A conclusão do Experimento 3 se mantém: as medidas vêm do sinal, e o modelo só redige o texto. O modelo maior pode servir como checagem de bom senso, mas não como fonte da medida.

## Experimento 5b: verificação automática de fatos inventados na reescrita

Uma segunda chamada (Flash-Lite) recebe a resposta original e a reescrita e lista toda afirmação da reescrita que não está na original, ignorando os [placeholders].

- **Fatos inventados que eu tinha marcado na leitura manual:** marcou 7 de 7.
- **Reescritas que eu tinha considerado limpas:** marcou 11 de 17. Relendo, a maioria desses alarmes procede. Quando a resposta original não tem conteúdo (sem exemplo, falso fracasso, história de vida), a reescrita cria uma história-modelo, como "misjudged the timeline for [Project Name]". Minha rotulagem manual tinha sido branda.

A verificação é útil como portão. Se ela encontrar afirmações sem apoio, o app não mostra o texto como "sua resposta melhorada". Ele mostra como "estrutura de exemplo, preencha com a sua história real", ou primeiro faz ao usuário as perguntas que faltam.

## Experimento 1c: respostas de 3 minutos e o loop do Whisper

| Trecho de 3 min | Anotados | Prompt + condicionamento | Hotwords em cada janela, sem condicionamento |
|---|---|---|---|
| long0 (entrevista com CEO) | 32 | 30 | 31 |
| long1 | 0 | 0 | 0 |
| long2 | 25 | 24 | 25 |
| long3 | 21 | 19 | 20 |
| long4 | 20 | 22 | 20 |
| long5 | 8 | 9 | 9 |
| **Total** | **106** | **104** | **105** |

As duas configurações levaram cerca de 47 a 84 s de CPU por resposta de 3 min. Num corte de 90 s que terminava no meio de uma frase, a configuração com condicionamento entrou em loop e gerou mais de 100 "uh" no último segundo. O protótipo usa hotwords em cada janela e um filtro de loop (`common.loop_filter`).

## Protótipo da análise proposta

`scripts/analyze.py <gravação> "<pergunta>"` gera o relatório completo em JSON. O exemplo está em `results/demo_report.json`: 90 s de uma entrevista real de podcast.

- **Entrega:** WPM total e falando, hesitações por minuto com horário, variação de pitch em semitons, pausas de hesitação e janelas de 15 s com ritmo e pitch.
- **Momentos:** até 3 eventos medidos e com horário, por exemplo "5 hesitações em 10 s em 0:43", "ritmo 244 wpm contra a sua mediana de 179 em 0:00" ou "entonação plana".
- **Conteúdo:** o checklist de entrevista com evidência literal validada, a correção principal, um exercício de 30 s e a reescrita. A reescrita passa pela verificação de fatos e é rotulada como `your_answer_improved` ou `example_structure`.

No exemplo, o checklist apontou `specific_example` como a correção principal. A reescrita saiu como estrutura com placeholders e foi rotulada corretamente como "estrutura de exemplo".

## Proposta de produto (com base nos testes)

### O que o usuário vê depois de cada tentativa

1. **Um foco para a próxima tentativa.** Primeiro vem o conteúdo, se uma verificação importante falhou: responder à pergunta, exemplo concreto, reflexão genuína, tom, autoria. Senão, o problema de entrega mais forte entre os medidos.
2. **Até 3 momentos com horário**, que a pessoa clica e ouve: aglomerado de hesitações, pausa de hesitação, trecho corrido, trecho monótono, trecho sem olhar para a câmera.
3. **Reescrita honesta.** Se faltam fatos, o app pergunta antes ("Qual foi o resultado? Tinha número?") e reescreve só com o que a pessoa respondeu. Se não der, mostra uma "estrutura de exemplo" com lacunas, nunca "sua resposta melhorada" com fatos inventados.
4. **Regravar a mesma pergunta** e comparar só no foco: hesitações por minuto, variação de pitch em relação à própria linha de base, verificação que passou a passar.
5. **Tendências** só para as medidas estáveis: variação de pitch (ICC 0,92) e velocidade de articulação (0,75). As pausas ficam como momentos, nunca como nota.

### O que não construir

- Nota geral de "comunicação" ou de "confiança".
- Postura ou "linguagem corporal" como nota. A evidência é fraca, e os testes não mostraram nada medível que importe.
- Nota de voz dada por modelo de linguagem, que falhou no Experimento 3.
- Comparação com um número universal. Usar a pessoa contra ela mesma e a meta do exercício.
- Guardar geometria do rosto (risco da BIPA). O olhar roda no navegador, e só o resumo vai ao servidor: % do tempo olhando para a câmera e os trechos.

### Como encaixar no código atual (fácil de implementar)

O app já tem um worker separado que chama o ffmpeg como subprocesso. O caminho mais simples:

| Peça | Hoje | Proposto |
|---|---|---|
| Transcrição | `gpt-transcribe` (OpenAI) | Whisper large-v3-turbo com o prompt de hesitações e hotwords. Pode rodar local no worker (cerca de 50 s de CPU para 3 min) ou via API compatível (ex.: Groq, [US$ 0,04/hora de áudio](https://console.groq.com/docs/model/whisper-large-v3-turbo), cerca de US$ 0,002 por resposta). O comportamento com hesitações na API precisa ser testado |
| Pausas | ffmpeg silencedetect -35 dB | Silero VAD (ONNX, licença MIT) |
| Voz | só volume médio e de pico | Pitch em semitons via Praat/parselmouth (GPL; uso só no servidor, sem distribuir o binário. Uma revisão jurídica rápida não faz mal) |
| Conteúdo | rubrica de 5 notas, via OpenAI | Checklist de entrevista com prioridade e verificação de fatos. Funciona com o Gemini Flash-Lite. O código de validação de evidência literal já existe em `analysis/content.ts` |
| Visual | MediaPipe Pose (ombros, nariz, pulsos) | MediaPipe Face Landmarker com íris e calibração de dois pontos, rodando no navegador. O pacote `@mediapipe/tasks-vision` já está no app |
| Integração | `processSession` em TypeScript | O worker chama `python analyze.py` como subprocesso, como já faz com o ffmpeg, e grava o JSON no `report`. No Docker, isso exige adicionar Python e os pacotes à imagem |

Custo estimado por análise de 3 min no plano pago:
- transcrição: cerca de US$ 0,002 via API, ou só CPU se rodar local;
- duas chamadas ao Gemini Flash-Lite com texto: menos de US$ 0,001.

O custo de modelo deixa de ser relevante para o preço do plano.

## Limitações destes testes

- **Sem avaliação humana independente.** Tudo foi medido contra manipulações controladas ou contra respostas escritas por mim. Ainda não mostra que as medidas e o feedback concordam com recrutadores, nem que o usuário melhora. É para isso que serve o `ROTEIRO_GRAVACAO.md`.
- **Fala lida e podcasts.** O LibriSpeech é fala lida, e os podcasts têm mais de um locutor. Uma resposta de entrevista real pode se comportar diferente.
- **Olhar.** O teste usou imagens sintéticas de um único rosto.
- **Modelos testados.** Só os Gemini Flash-Lite foram testados de forma ampla. O 3.5 Flash teve 11 chamadas, e os maiores ficaram indisponíveis no plano gratuito.
- **Hesitações.** "Like" e "you know" não foram avaliados. A anotação do PodcastFillers cobre basicamente "uh/um".

## Próximos passos sugeridos

1. Você grava as partes A e B do roteiro. Com isso eu valido o olhar real e a robustez a microfone.
2. 3 a 5 pessoas gravam a parte C, e 2 a 3 avaliadores preenchem a parte D. Eu meço a concordância do app com os humanos.
3. Se a concordância for boa, implemento no app nesta ordem: transcrição com hesitações e VAD; pitch e momentos com horário; checklist de conteúdo com perguntas de fatos; regravar e comparar; olhar para a câmera.

## Validação com as gravações do usuário (8 vídeos, webcam do notebook, 1280×720, inglês)

Os vídeos seguiram `SCRIPT_GRAVACAO.md`, e o gabarito está em `data/script_answer_key.json`. Os scripts estão em `scripts/user*.py`, e os resultados em `results/user_*.json`.

### Olhar (parte 1)

Os seis blocos (câmera, tela, câmera, teclado, câmera, lado) foram localizados pelos horários das palavras da contagem. Depois rodei o MediaPipe em 379 quadros (rosto detectado em 100%). A calibração usou o primeiro bloco de "câmera".

| Comparação | Melhor sinal | AUC |
|---|---|---|
| câmera × olhar para o lado | íris (horizontal) | **0,99** |
| câmera × olhar para o teclado/anotações | abertura da pálpebra (cai de 0,59 para 0,33) + íris | **0,98** |
| câmera × centro da tela | qualquer sinal | **0,27 a 0,65 (falha)** |

O rosto ocupava cerca de 140 px de largura, e cada olho tinha cerca de 15 px de altura. Nessa resolução, a diferença entre olhar a lente e olhar o centro da tela, alguns graus, fica abaixo do que a íris consegue mostrar. A calibração de dois pontos também falhou (37% de acerto).

**Decisão:** o produto detecta com confiança "desviou o olhar" e "olhou para baixo, para as anotações". Isso é útil em entrevista gravada, em que ler anotações é um erro comum. O produto não deve prometer "olhe para a câmera, não para a tela" com webcam comum, a não ser que o rosto esteja grande no quadro. Para esse caso, é preciso testar com a pessoa mais perto da câmera.

### Voz (partes 2 a 5: o mesmo texto lido de jeitos diferentes)

| Parte | Pedido | WPM | Variação de pitch (st) | Pausas VAD ≥0,5 s | Hesitações (Whisper / Gemini) | ffmpeg -35 dB (método atual) |
|---|---|---|---|---|---|---|
| 2 | natural | 151 | 4,38 | 3 | 0 / 0 | **0,0 s** |
| 3 | monótono | 159 | **3,66 (-16%)** | 6 | 0 / 0 | 0,0 s |
| 4 | corrido | **184 (+22%)** | 4,18 | **0** | 0 / 1 | 0,6 s |
| 5 | hesitações + pausas | 102 | 4,43 | **13** | **7 / 8** (script: 8; você pulou algumas e acrescentou uma) | 4,6 s |
| 6–7 | respostas lidas com naturalidade | 157–177 | 4,61–4,69 | 3–6 | 0 / 0 | 0,8–1,1 s |
| 8 | resposta com jargão | 134 | **1,72 (-61% contra a sua média)** | 3 | 0 / 1 | 0,0 s |

- **Velocidade, pausas e hesitações** reagiram como esperado.
- **O método atual do app** (ffmpeg) não achou nenhuma das 3 pausas da fala natural. Isso confirma no mundo real o que o Experimento 2 tinha mostrado.
- **O achado mais interessante:** a monotonia "de propósito" (parte 3) baixou o pitch só 16%. Ler o texto cheio de jargão (parte 8), sem querer, baixou 61%. As pessoas não percebem quando estão monótonas, e a medida pega. Isso só aparece comparando com a linha de base da própria pessoa. Dentro de uma gravação só, a resposta inteira é plana e nada se destaca.
- **Gemini Flash-Lite em áudio real:** percebeu a direção da monotonia (nota 2 contra 3) e do ritmo corrido (4 contra 3). Mas estimou a parte 5, a mais lenta (102 wpm), como mais rápida que a natural (133 contra 125 wpm). A conclusão se mantém: o modelo não serve como medida.

### Pausas de hesitação: regra ajustada (v2)

No áudio real, a regra v1 marcou pausas naturais antes de conjunções ou pronomes relativos que o Whisper não pontuou ("agency ‖ where", "decisions ‖ and"). A regra v2 (`scripts/pause_rule.py`) também trata como natural a pausa antes de "and/where/that/which/I..." e tem alguns ajustes para vírgulas.

- **Gravações do usuário (partes 5 a 8):** a v2 marcou 5 pausas. Três são hesitações plausíveis ("from ‖ channels", que estava no script, "I spent ‖ two years" e "our event ‖ pipeline"). Duas são discutíveis ("one-on-one ‖ the same afternoon", "proudest of ‖ is").
- **LibriSpeech:** com a v2, a pausa natural marcada por engano continuou sendo 1 de 105. As pausas inseridas detectadas caíram de 45 para 39 de 72.

**Decisão:** pausas de hesitação ficam como observação de baixa prioridade, no máximo uma por relatório, com o áudio do trecho para a pessoa ouvir.

### Conteúdo (partes 6 a 8)

| Parte | Defeito plantado | Prompt atual do app | Checklist proposto (v1) | Checklist + `clear_language` (v2) |
|---|---|---|---|---|
| 6 conflito | nenhum | média 4,75; "Clarify Phrasing" | nenhuma falha → polimento (2 rodadas iguais) | nenhuma falha → polimento |
| 7 fracasso | falso fracasso, sem lição | "Choose Higher Impact Examples" (perto) | **genuine_reflection** (2 de 2 rodadas) | **genuine_reflection** |
| 8 projeto | jargão | Clarity 3; **"Clarify Technical Terms"** | nenhuma falha, só polimento: **não havia verificação para isso** | **clear_language** |

A verificação de fatos rotulou a reescrita da parte 7 como "estrutura de exemplo", porque ela inventava um fracasso novo. Isso está correto.

O jargão era uma lacuna proposital do teste, e a rubrica atual de Clarity pegava. Acrescentei a verificação `clear_language`. Rodando de novo o conjunto de 12 respostas do Experimento 5, a prioridade exata acertou:
- r1: 12 de 12;
- r2: 10 de 12;
- r3 (com a verificação nova): 9 de 12.

No total, foram **31 de 36 (86%)**. Os erros sempre escolheram uma verificação vizinha: `specific_example` no lugar de `result_specific`, `concise_setup` ou `relevance_to_role`. O próximo ajuste é restringir `specific_example` a perguntas comportamentais.

### O que isto muda na proposta

1. **Linha de base pessoal.** A comparação com as gravações anteriores da pessoa precisa entrar desde o início. É ela que transforma a medida de pitch em feedback útil ("nesta resposta sua voz ficou bem mais plana que o normal").
2. **Olhar.** O foco vira "desviou o olhar" e "olhou para as anotações", e não "câmera × tela".
3. **Conteúdo.** Entra a verificação de linguagem clara (jargão).

## Correção importante: entonação e ruído da rede elétrica (60 Hz)

Ao testar o fluxo completo no navegador, a mesma resposta (parte 6) mediu 4,68 semitons no arquivo original e 1,86 semitons gravada pelo app. Investigando:

- **Causa:** os arquivos originais têm energia forte em 60 Hz, provavelmente zumbido da rede elétrica do Brasil, que é de 60 Hz, ou voz rouca/creaky. O piso do detector de pitch, que era adaptativo e descia até 50 Hz, deixava o rastreador pular entre cerca de 60 Hz (o zumbido) e cerca de 100 Hz (a voz real). Cada pulo vale quase uma oitava, e isso inflava a variação em 2 a 3 vezes.
- **Por que só a gravação do app escapou:** o navegador aplica supressão de ruído e removeu o zumbido.
- **Correção:** piso de 75 Hz nas duas passagens do Praat, que é o padrão do Praat para vozes graves.
  - A mesma fala passou a medir 1,82 st no arquivo e 1,86 st pelo navegador.
  - Nas manipulações do LibriSpeech, os resultados não mudaram: -44%, -68% e -89% na entonação comprimida, e cerca de 0% com ruído, volume e telefone.

Os números corretos das suas gravações (piso de 75 Hz):

| Parte | Pedido | Variação de pitch (st) | Em relação à mediana das leituras normais (1,86) |
|---|---|---|---|
| 2 | natural | 1,88 | 101% |
| 3 | monótono | **1,38** | **74%** |
| 4 | corrido | 1,60 | 86% |
| 5 | hesitações | 1,99 | 107% |
| 6 | resposta conflito | 1,84 | 99% |
| 7 | resposta fracasso | 1,90 | 102% |
| 8 | resposta com jargão | 1,73 | 93% |

**O "achado mais interessante" da seção anterior estava errado.** A leitura com jargão não ficou 61% mais plana; o número vinha do zumbido. A conclusão correta: a monotonia proposital foi detectada (74% da linha de base), e as leituras normais ficaram entre 86% e 107%. O limite de "voz mais plana que o normal" passou para 78% da linha de base pessoal (`VOICE_FLAT_RATIO`).

**Lição para o produto:** gravações reais têm zumbido, eco e vozes graves, coisas que não aparecem no LibriSpeech. Testar no fluxo real do navegador pegou um erro que os testes com dados públicos não pegavam.

## Qual transcrição erra menos nas suas gravações? (`scripts/user6_asr_wer.py`)

A referência é o texto do script que você leu. Você mudou algumas palavras, então existe um piso de erro que não vem da transcrição. Os "um/uh" foram removidos antes de calcular a taxa de erro por palavra (WER).

| Modelo | WER médio (partes 2, 6, 7, 8) | Parte 8 (jargão) | Tempo total (CPU, 8 núcleos) |
|---|---|---|---|
| **Whisper large-v3-turbo** (escolhido) | **6,8%** | 15,2% | 51 s |
| Whisper large-v3 | 7,5% | 14,1% | 169 s |
| Gemini 3.5 Flash-Lite | 7,6% | 21,2% | 31 s (API) |

O turbo é tão preciso quanto o large-v3 e 3 vezes mais rápido, por isso continua sendo a escolha. A maior parte dos erros está em siglas e jargão (parte 8) e em trechos como "last spring" virando "last drink". O coach foi instruído a ignorar frases que parecem erro de reconhecimento e a não comentar a entrega (hesitações, pronúncia), que é medida separadamente.

## Estado da implementação no app (27–28/11/2026)

O que entrou no app, com o código em `src/Talklith`:

1. **Worker em Python** (`analysis/python/talklith_audio.py`):
   - transcrição literal com "um/uh" e horário de cada palavra, com filtro de loop;
   - pausas medidas por VAD;
   - pitch em semitons com piso de 75 Hz.
2. **Regras de entrega** (`analysis/delivery.ts`): pausas de hesitação (regra v2), linha de base pessoal, até 3 momentos com horário e um único foco para a próxima tentativa.
3. **Coach de conteúdo** (`analysis/coach.ts`):
   - checklist de entrevista com 10 itens, ou checklist geral com 7, sempre com citação literal;
   - uma correção principal, um exercício de 30 s e uma reescrita;
   - verificação de afirmações sem apoio;
   - reescrita a partir dos fatos que o usuário informa (`/api/sessions/:id/rewrite`).
4. **Provedor de modelo** (`lib/llm.ts`): Gemini (padrão) ou OpenAI.
5. **Olhar no navegador** (`analysis/gaze.ts` e `recorder.tsx`): Face Landmarker com calibração durante a contagem regressiva; só o resumo sai do dispositivo.
6. **Relatório novo:**
   - foco, comparação com a tentativa anterior ("melhorou?") e momentos que tocam o vídeo do ponto marcado;
   - transcrição clicável com as hesitações destacadas;
   - números comparados com a linha de base pessoal;
   - lembrete do foco ao praticar de novo o mesmo exercício.
7. **Testes:** 23 unitários, 14 de integração com Postgres real e 2 de Python. Também rodei o fluxo completo no navegador com a sua gravação injetada como câmera e microfone: login, calibração, gravação, upload, worker e relatório. Foram 60 s do envio até o relatório.

## Novo modo: Ler e explicar (28/11/2026)

**Inspiração:** o [unprompted.cool](https://www.unprompted.cool/) tem dois modos. "Off the cuff" sorteia uma palavra e dá 1 minuto de fala. "Deep research" sorteia um conceito ("The Lindy effect", "The false positive paradox"), dá 10 minutos para a pessoa pesquisar sozinha e depois cronometra a fala. A mecânica é a roleta ("Spin"), com tipografia grande e timers configuráveis. Ele não fornece conteúdo nem dá feedback. O Talklith fornece o texto e avalia a compreensão.

### Fluxo

1. Escolher a trilha (Ciência e tecnologia, Negócios e economia, Mente e comportamento, Ideias e paradoxos, ou qualquer uma).
2. **Spin:** sorteia o tema, sem repetir os 20 últimos, e um ouvinte aleatório (amigo, criança de 12 anos ou gestor ocupado).
3. **Leitura de 5 minutos:** trecho real da Wikipedia, de 550 a 850 palavras, sem nenhuma reescrita por IA, com atribuição CC BY-SA 4.0 na página.
4. **Explicação sem o texto:** gravação com olhar e voz, como nos outros exercícios.
5. **Relatório:** ideia principal (captada, parcial ou perdida), cobertura de cada ponto-chave com citação, imprecisões ("Você disse" contra "O artigo diz", com as duas citações verificadas), estrutura, adequação ao ouvinte, exemplo e fechamento. Mais o foco único e a entrega.

### Por que conteúdo real, e como

O conteúdo vem de trechos literais da Wikipedia. Isso elimina o risco de o usuário aprender um fato inventado por IA. A IA só propõe a ideia principal e de 3 a 5 pontos-chave, e cada ponto precisa de uma citação exata do trecho, verificada pelo script. A biblioteca tem 46 temas; dois foram descartados, um porque os pontos não se verificaram e outro por um redirecionamento errado.

### Teste de hipótese: o coach detecta erros de compreensão?

Escrevi 8 explicações sobre "Base rate fallacy" e "Network effect", com defeitos plantados (`scripts/explain_coach_test.mts`, resultados em `results/explain_coach_test.json`):

| Caso | Defeito | Correção principal escolhida | Resultado |
|---|---|---|---|
| e1 | nenhum | clear_close (polimento) | ok |
| e2 | contradiz o texto ("falsos positivos somem") | accuracy, com 3 imprecisões citadas | ok |
| e3 | perde a ideia principal (só fala de tribunais) | main_idea | ok |
| e4 | fato inventado ("descoberta por Einstein em 1952") | accuracy, com a imprecisão citada | ok |
| e5 | jargão para uma criança de 12 anos | audience_fit | ok |
| e6 | nenhum (boa explicação para o gestor) | coverage (3 de 4 pontos não citados) | discutível: a explicação era boa, mas deixou de fora pontos do texto |
| e7 | cobertura rala | coverage | ok |
| e8 | confunde com economias de escala | accuracy | ok |

O resultado foi 7 de 8, e o oitavo é discutível. Como o exercício é explicar o que se leu, apontar o que ficou de fora faz sentido. Nas explicações boas (e1 e e6), nenhuma imprecisão foi inventada.

**Teste no navegador:** fiz o fluxo completo (spin, leitura, explicação, envio e relatório) com câmera e microfone falsos. Usei de propósito a sua gravação sobre outro assunto, e o relatório marcou corretamente "ideia principal perdida, 0 de 3 pontos". Uma explicação real ainda não foi testada.

## Teste com palestras reconhecidamente boas e ruins (TED, 28/11/2026)

**Critério de "boa" e "ruim":** o dataset público de avaliações do TED.com (`ted_main.csv`, 2.550 palestras), em que o público vota em adjetivos.
- **"Ruins":** as palestras com maior proporção de votos "Longwinded" (prolixa) e "Confusing" (confusa), entre 17% e 26% dos votos. A mediana do TED é 2%.
- **"Boas":** as com menor proporção desses votos (0,1% a 0,3%) e muitos votos positivos (Inspiring, Persuasive, Informative), todas com 2.000 votos ou mais.
- **Filtros:** só palestras com um orador, de 8 a 21 minutos, sem música ou performance.
- **O que foi analisado:** os 3 primeiros minutos de cada uma (a abertura), com o pipeline do app (Whisper com hesitações, VAD, pitch e checklist geral), como se fosse o exercício "abrir uma palestra".
- **Licença:** as palestras TED são CC BY-NC-ND 4.0. O áudio foi usado só nesta avaliação interna e não está no repositório.

### Rodada 1: 10 boas contra 10 ruins (`results/ted_results_v1.json`)

| Medida | Boas (mediana) | Ruins (mediana) | Separa os grupos? |
|---|---|---|---|
| Itens do checklist reprovados | 1 | 3 | sim, AUC 0,82, p = 0,01 |
| Hesitações por minuto | 0,3 | 3,3 | sim, AUC 0,77, p = 0,048 |
| Pausas por minuto | **10,7** | **5,8** | os bons pausam mais (AUC 0,72) |
| Pausas no meio da frase | 1 | 2,5 | fraco (AUC 0,68) |
| Variação de pitch | 3,5 st | 3,3 st | não |
| Palavras por minuto | 156 | 163 | não |

**Problema de calibração encontrado:** os itens "ponto principal claro" e "segue a estrutura" reprovaram 7 das 10 aberturas mais bem avaliadas. As palestras boas costumam abrir com uma história, e o app as punia por não declarar a ideia logo de cara nem seguir a estrutura sugerida ao pé da letra. Ajustei as duas definições:
- uma abertura com história ou pergunta passa se o ponto ou o que está em jogo fica claro;
- a estrutura sugerida é um guia, não uma regra.

### Rodada 2: mesmas 20 palestras, checklist ajustado (`results/ted_results_v2.json`)

- **Itens reprovados:** 0,9 nas boas contra 2,1 nas ruins (AUC 0,89, p = 0,002).
- **"Ponto principal claro":** agora reprova 2 de 10 boas e 8 de 10 ruins.
- **"Conciso":** reprova 2 de 10 boas e 8 de 10 ruins. Isso bate com os votos de "prolixa".
- **Escore combinado** (itens reprovados + hesitações + pausas no meio da frase): AUC 0,92.

Como o ajuste foi feito olhando esses mesmos dados, os números da rodada 2 são otimistas.

### Rodada 3 de confirmação: 6 boas e 6 ruins que nunca tinham sido vistas, sem nenhum ajuste (`results/ted_results_holdout.json`)

| Medida | Boas | Ruins | AUC |
|---|---|---|---|
| Itens reprovados | 0,5 | 1,0 | 0,83 (p = 0,04) |
| Hesitações por minuto | 0,3 | 2,7 | 0,78 |
| Pausas por minuto | 9,2 | 2,3 | 0,81 (bons pausam mais) |
| Escore combinado | 1,5 | 3,6 | 0,69 (Sal Khan, bem avaliado, tem 4 hesitações/min) |

**Bug corrigido com este teste:** em aberturas fortes, o modelo às vezes escolhia como correção principal um item que tinha **passado**, e isso virava o foco à frente da entrega. Agora uma correção só passa à frente da entrega quando o item realmente reprovou; caso contrário, vira "polimento".

### O que isto diz

- **Detectam o que o público pune:** o checklist de conteúdo, as hesitações e a quantidade de pausas apontam na direção certa em dados novos.
- **Variação de pitch não separa palestrantes profissionais.** Continua útil para comparar a pessoa com ela mesma (detectou a leitura monótona), mas não deve virar nota.
- **Ideia de melhoria:** "poucas pausas" (menos de 4 por minuto) separou os grupos melhor que a velocidade e pode virar uma observação de entrega.

### Limitações

- **Amostras pequenas:** 20 palestras mais 12 de confirmação.
- **Todas as "ruins" são de palestrantes profissionais.** O teste mostra a capacidade de separar o bom do mediano, não do amador.
- **Época das gravações:** as "ruins" são mais antigas (2002–2014), e a qualidade do áudio pode influenciar.
- **Avaliação do público:** os votos valem para a palestra inteira; o app analisou só os 3 primeiros minutos.

## Checklist de conteúdo mais exigente (`scripts/checklist_strictness.mts`)

**Problema:** na resposta real de "Tell me about yourself" do fundador, o checklist aprovou "Your own actions are clear" com "There I became vice president" (um cargo, não uma ação) e "Relevant to the role" com "it's time for gaining market experience by joining this company" (o que a pessoa ganha, não o que ela traz).

**Conjunto de teste, medido nas duas direções:**
- **Armadilhas lenientes** (`data/checklist_strictness.json`, s01–s04): respostas que soam bem mas deveriam reprovar um item. s01 é a resposta real, com o nome trocado.
- **Falhas plantadas:** as 9 respostas com uma falha conhecida do Experimento 5 (`data/exp5_answers.json`).
- **Respostas fortes:** as 3 boas do Experimento 5 mais s05–s07. Nenhum item deveria reprovar.

**O que mudou em `analysis/coach.ts`:**
- **Definições com exemplos de reprovação:** cargo, responsabilidade ou "fiz parte do time" não é ação; "me fez crescer" não é resultado; "vou ganhar experiência" ou "vou ser muito útil" sem dizer como não é relevância.
- **Ordem do esquema:** citação, depois nota, depois decisão (antes a decisão vinha primeiro). O resumo agora vem por último.
- **Instrução:** julgar como um gestor exigente mas justo e não aprovar nada que precise ser suposto.
- **Relevância depende da pergunta:** uma história sobre uma situação passada não precisa dizer o que a pessoa traria para a vaga. Na primeira versão, isso reprovou 1 de 3 histórias fortes.
- **Fronteiras entre itens:** "it helped" conta como resultado declarado (vago, então reprova só em "Specific result"); responder a uma pergunta de "a time" só com opiniões gerais reprova "Answers the question".

**Resultados (2 rodadas cada, Gemini 3.5 Flash-Lite):**

| Medida | Antes (`before-full`) | Depois (`after-E`) |
|---|---|---|
| Armadilhas lenientes pegas | 10/16 (63%) | **16/16 (100%)** |
| Aprovações corretas mantidas nas armadilhas | 4/4 | 4/4 |
| Falha plantada reprovada | 17/18 | **18/18** |
| Falha plantada como correção principal | 15/18 | 16/18 |
| Respostas fortes sem nenhum item reprovado | 12/12 | 12/12 |
| Reprovações indevidas em respostas fortes | 0/102 | 0/102 |

Na correção principal, "Answers the question" também conta como certa para "sem exemplo" e "falsa fraqueza", porque esse item reprova por definição nesses casos e vem antes na ordem de prioridade.

**Exercícios que não são entrevista (checklist geral):** a instrução de exigência vale só para entrevistas, porque só foi medida lá. O checklist geral recebeu apenas a nova ordem do esquema (citação, nota, decisão; resumo no fim). Conferi nas 12 palestras TED de confirmação, rodando as duas versões no mesmo dia:

| Versão | Itens reprovados, boas (média) | Ruins (média) | AUC |
|---|---|---|---|
| Anterior (`results/ted_results_holdout_before-rerun.json`) | 0,67 | 1,33 | 0,78 |
| Atual (`results/ted_results_holdout_after.json`) | 0,83 | 1,67 | 0,79 |

A separação entre boas e ruins ficou igual. A diferença para a rodada original (AUC 0,83) é variação entre rodadas do modelo: a versão anterior, rodada de novo, também caiu para 0,78.

**Resposta real (s01), depois:** reprova "Your own actions are clear" ("você disse um cargo, não uma ação"), "States the result" ("crescimento pessoal, não um resultado") e "Relevant to the role". Antes, só os dois últimos reprovavam.

**Limitações:**
- **Ajuste feito nos mesmos casos:** as versões intermediárias (A a D, em `results/`) foram ajustadas olhando estes casos, então os números do "depois" são otimistas.
- **Respostas escritas:** fora s01, as respostas foram escritas para o teste.
- **Amostra pequena:** 21 respostas.
- **Ordem de prioridade nem sempre seguida:** em "setup longo" (a05), o modelo às vezes escolhe "Specific result" como correção principal em vez de "Short setup".

## Checklist: "could be stronger" e citações que mostram algo

**Problemas vistos na segunda resposta real do fundador** (s08, "Tell me about yourself and what makes this next step the right one for you"):
- **Citações arbitrárias:** "Plain language" e "Constructive tone" mostravam a frase de abertura ("Hello, my name is Fernando…"), que não prova nada.
- **Aprovações fracas:** "Relevant to the role" passava com "very good computer knowledge and programming knowledge", uma afirmação genérica e sem prova. "Answers the question" também passava, embora o porquê do próximo passo fosse só de passagem.

**Causas:**
- **Citação obrigatória:** a citação era um campo obrigatório de cada item. Em itens que não dependem de um trecho (ausência de jargão, tom), o modelo preenchia o campo com a abertura.
- **Só dois níveis:** com "passou" e "reprovou", uma resposta fraca mas tecnicamente certa só podia passar.

**O que mudou em `analysis/coach.ts`:** as regras são gerais, então qualquer item novo herda tudo sem trabalho manual.
- **Trecho interno de cada item (`basis`):** o modelo cita as palavras, compara com a definição, escreve a nota e decide. Esse trecho não é mostrado ao usuário. Citar antes de decidir é o que faz um cargo ou só "we" reprovarem: sem esse passo, s02 passou "Your own actions are clear" com "I was responsible for the whole thing" (`results/checklist_strictness_H-traps.json`).
- **Citações mostradas numa lista separada e opcional:** só para itens cuja nota aponta algo específico que a pessoa disse. Itens de ausência, de algo que falta ou da resposta como um todo ficam sem citação.
- **"Could be stronger" vem depois da decisão:** é uma marca em itens aprovados, decidida só depois de passou/reprovou. Como terceiro status no mesmo campo, ele virou o meio-termo fácil: a04 ("só we") e s02 ("responsável por tudo") caíram de reprovado para "partial", embora a definição diga que reprovam (`results/checklist_strictness_after-I.json`).
- **"Não se aplica" mais restrito (só em entrevistas):** vale só quando a pergunta não pede aquilo. Se a resposta devia ter feito e não fez, reprova. Antes, em "tell me about yourself", o resultado ausente às vezes virava "não se aplica".
- **Duas definições esclarecidas:** "Answers the question" agora exige todas as partes da pergunta, e uma parte respondida só de passagem conta como "could be stronger". Em "tell me about yourself", espera-se uma conquista com o que resultou dela.
- **Correção principal:** é o primeiro item reprovado na ordem de prioridade. Se nada reprovou, é o primeiro "could be stronger". Um "could be stronger" nunca passa à frente de um problema claro de entrega.
- **Interface:** ícone "–" âmbar com a etiqueta "could be stronger". Ele conta como aprovado em "Content checks passed" e no progresso. Ir de "could be stronger" para passou, ou o contrário, não aparece em "o que mudou", porque essa diferença varia entre análises da mesma resposta.

**Resultados** (2 rodadas cada; "antes" é a versão do commit `2f563c0`, "depois" é `results/checklist_strictness_after-K.json`):

| Medida | Antes | Depois |
|---|---|---|
| s08: pontos fracos sinalizados (relevância, responde à pergunta) | 0/6 (3 rodadas) | **4/4** |
| Armadilhas s01–s04 reprovadas | 16/16 | 14/16 (as outras 2 ficaram "could be stronger") |
| Falha plantada reprovada | 18/18 | 17/18 (a08, resultado vago, ficou "could be stronger" numa rodada) |
| Respostas fortes: reprovações indevidas | 0/102 | 0/102 |
| Respostas fortes: "could be stronger" | (não existia) | 2/102 |
| Itens com citação (s01–s07 e a01–a12) | 254/304 (83%) | 63/314 (20%) |
| "Plain language" e "Constructive tone" aprovados com citação | 62/73 | 10/74 |
| Itens de ação e resultado aprovados com citação | 71/77 | 18/68 |
| Mesmo status entre duas rodadas | 154/165 (93%) | 148/173 (86%) |
| Troca entre passou e reprovou entre rodadas | 3/165 (2%) | 1/173 (1%) |

**Como ler:**
- **Pior ou melhor:** o "depois" erra para o lado de "could be stronger" em vez de aprovar. Antes, os erros eram aprovações.
- **Concordância entre rodadas:** caiu porque agora há mais níveis. A maior parte das diferenças é entre passou e "could be stronger" (9) ou entre reprovou e "could be stronger" (8). A troca grave, de passou para reprovou, ficou em 1 de 173.
- **Analisar duas vezes e combinar:** não adotei. Dobraria as chamadas ao modelo para reduzir uma troca grave que já é rara, e o novo nível já absorve os casos limítrofes.
- **Custo das citações:** agora há menos citações em aprovações úteis (uma ação ou um resultado). A nota continua explicando, mas a prova visual aparece menos.

**Limitações:**
- **Rodadas e casos:** 2 rodadas e 22 respostas. A rodada de confirmação parou na cota diária gratuita do Gemini (500 pedidos por dia).
- **s08 reconstruído em parte:** a frase do meio veio das notas do relatório.
- **Checklist geral não remedido:** o checklist geral (apresentações, pitches) recebeu as mudanças de citação e de "could be stronger", mas não foi remedido nas palestras TED por causa da cota. A decisão passou/reprovou desse checklist não mudou de regra.
