# Roteiro de gravação para validar com gente real

Objetivo: testar com gravações reais o que os dados públicos não cobrem, ou seja, o olhar para a câmera, microfones de verdade e respostas reais de entrevista avaliadas por humanos.

Tempo estimado: 25 min para você (partes A e B). As partes C e D levam cerca de 20 min por participante e cerca de 1 h por avaliador.

## Antes de começar

- Grave com a webcam do notebook, na distância normal de uma chamada (50–70 cm), em MP4 ou WebM. O app da câmera do sistema serve.
- O ambiente pode ser normal. Não precisa ser silencioso de estúdio.
- Coloque os arquivos numa pasta do Google Drive (como você fez com o zip) e me mande o link.
- Use nomes de arquivo neste formato: `pessoa_parte_item.mp4`, por exemplo `voce_A_1.mp4` ou `ana_C_q3.mp4`.
- **Consentimento:** avise os participantes que as gravações serão analisadas por modelos de IA, incluindo o Gemini no plano gratuito, em que o Google pode usar o conteúdo para melhorar os produtos dele. Também avise que os arquivos serão apagados depois do teste.

## Parte A: olhar para a câmera (você; cerca de 3 min)

Leia em voz alta qualquer texto em inglês e siga um cronômetro visível, trocando o olhar a cada 10 s exatos:

| Tempo | Para onde olhar |
|---|---|
| 0:00–0:10 | câmera (a lente) |
| 0:10–0:20 | centro da tela (onde estaria o rosto do entrevistador) |
| 0:20–0:30 | câmera |
| 0:30–0:40 | canto inferior da tela ou anotações no teclado |
| 0:40–0:50 | câmera |
| 0:50–1:00 | lado (fora da tela) |

- `A_1`: a sequência acima, sentado normalmente.
- `A_2`: a mesma sequência com a janela do vídeo posicionada logo abaixo da câmera, no alto da tela. Esse é o caso difícil.
- `A_3`: se você usa óculos, repita `A_1` com óculos.

## Parte B: a mesma resposta, de jeitos diferentes (você; cerca de 10 min)

Pergunta: **"Tell me about yourself."** Responda em cerca de 60 s, com o mesmo conteúdo em todas as versões:

| Arquivo | Como falar |
|---|---|
| `B_1` | natural |
| `B_2` | propositalmente monótono, sem variar a entonação |
| `B_3` | rápido e corrido, como se estivesse nervoso |
| `B_4` | devagar, com pausas claras no fim das frases |
| `B_5` | com muitos "um/uh" e algumas pausas no meio das frases |
| `B_6` | natural de novo, agora com o microfone do celular ou de um fone (compare com `B_1`) |

## Parte C: respostas reais (3 a 5 pessoas; cerca de 20 min cada)

Cada pessoa grava uma resposta por pergunta, de 1 a 2 min, com 30 s de preparação e sem roteiro escrito:

1. Tell me about yourself.
2. Tell me about a time you had a conflict with a coworker.
3. Tell me about a time you failed.
4. Tell me about a project you're proud of.
5. Why do you want to work here? (a pessoa escolhe uma empresa real)
6. Tell me about a time you had to meet a tight deadline.

Variedade de pessoas ajuda: nativos e não nativos, homens e mulheres, níveis diferentes de experiência.

## Parte D: avaliação humana (2 a 3 avaliadores)

O ideal é ter pelo menos uma pessoa que já entrevistou candidatos. Os avaliadores não devem ver o feedback do app. Cada um assiste às respostas da Parte C e preenche `avaliacao_template.csv`, uma linha por resposta:

| Coluna | Escala |
|---|---|
| `advance` | 1–7: "Com base só nesta resposta, eu avançaria este candidato" |
| `answered_question` | sim/não |
| `specific_example` | sim/não |
| `own_actions_clear` | sim/não |
| `result_clear` | sim/não |
| `eye_contact` | 1–5 |
| `vocal_variety` | 1–5 (1 = monótono) |
| `pace` | lento / ok / rápido |
| `fluency_distracting` | 1–5 (5 = hesitações atrapalham muito) |
| `top_fix` | texto livre: a única coisa que mais melhoraria a resposta |

Com isso eu meço:
- se as métricas e o feedback do app concordam com os avaliadores;
- se a "correção principal" do app é a mesma que os humanos apontam;
- quanto os próprios avaliadores concordam entre si, que é o teto realista.
