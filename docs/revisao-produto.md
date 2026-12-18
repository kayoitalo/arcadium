# Revisão de produto — dezembro de 2026

Feita junto com a limpeza do código, lendo as telas pelo código, sem rodar o app (não há banco nesta máquina). Duas passadas isoladas: uma de design e produto, outra mecânica (detector de design e buscas de acessibilidade). Nada de funcionalidade foi removido neste PR: o que está em "decidir" espera a tua palavra.

## O que segura o app

- **A conversa** (`/overview`): um assunto por vez, com a prova na tela, e a regra de nunca dizer o que o dado não mostra. Estados de carga, demora, erro e vazio todos na voz do amigo e sempre com uma saída.
- **O Clássico** (`/classicos`, sala, estante): o ritual diário, o placar, a sequência e o cartão "mandar a primeira página". É o que dá vontade de voltar e de mostrar.
- **Descobrir** (`/discovery`): uma faixa por vez, com atalhos de teclado (↑ ↓ → K).

A linguagem visual é própria (o jornal, a caneta, a estante), nada de template. O risco é o contrário: densidade de metáfora.

## Notas (Nielsen, 0–4)

| Heurística | Nota | Por quê |
|---|---|---|
| Visibilidade do estado | 3 | "atualizado às", "sem sinal desde", "guardando tua resposta…" |
| Linguagem do mundo real | 3 | voz ótima, mas jargão próprio alto |
| Controle e liberdade | 3 | retirar avaliação, voltar pra hoje |
| Consistência | 2 | grupos do menu se comportam diferente; erro do retrato fora da voz |
| Prevenção de erro | 3 | apagar isolado e confirmado; "outro disco" pequeno e colado nos outros |
| Reconhecer em vez de lembrar | 2 | telas que só se acham sabendo o endereço |
| Flexibilidade | 3 | atalhos na conversa e no descobrir |
| Estética e minimalismo | 2 | a folha do jornal empilha umas 12 seções |
| Recuperação de erros | 3 | o jornal não tem "tentar de novo" |
| Ajuda | 1 | quase nada pra quem chega pela primeira vez |
| **Total** | **25/40** | |

## O que foi corrigido neste PR

- A folha do jornal era um `<main>` dentro do `<main>` do app; virou `<article>`.
- O bilhete da sala de escuta perdia o foco visível; agora a margem ganha a tinta amarela.

## Para decidir

**Juntar**
1. *Tua escuta* tem quatro telas e uma escondida que se sobrepõem: "o que mudou" compara 30 dias e um ano, o retrato tem a perspectiva dos últimos 30 dias, `/portrait/longo` ("de um ano pra cá") só se acha por um link no retrato, e `/year` conta o ano em capítulos. Dá pra virar três: retrato com seletor de tempo, teu ano (com o longo prazo dentro) e o histórico.
2. Restaurar os assuntos silenciados mora no retrato, mas é coisa da conversa ou dos ajustes.

**Desligar ou religar**

3. A semana do descobrir: `ARCADIUM_WEEKLY_ENABLED` está desligada, mas `weekly-discovery.tsx`, o `?semana=`, o "voltar à jornada da semana" e as semanas antigas continuam vivos. Sem id, `/discovery/week` manda pro jornal, o que é estranho. Ou some, ou volta.
4. `/api/recommendations/experiment` (ListenBrainz) só existe com flag e não tem tela.

**Esconder de quem não é o dono**

5. A aba "bastidores" dos ajustes (catálogo, MusicBrainz, "escreve agora", saúde da descoberta) é ferramenta de operador.

**Redirecionamentos antigos**

6. `/discovery/classicos` e `?collection=1` só existem pra links velhos; dá pra tirar quando não houver mais nenhum por aí.

**Polir (sem mudar o produto)**

7. A folha do jornal: separar a primeira página (manchete, capa, entrar na sala, placar) do caderno (tabela, vitrola, pilha, gêneros), recolhido ou numa segunda dobra.
8. A linha de datas do jornal tem até quatro botões de 11px com 24px de altura ("outro disco", "2ª edição", "edição da noite", "voltar pra hoje"). No celular, o alvo é pequeno e "outro disco" sorteia de novo.
9. O jornal mostra erro só na rotativa, sem botão de tentar de novo (a sala e a estante têm).
10. "tua escuta" troca o rótulo pela tela atual; "o clássico" não. E abrir o menu dispara seis chamadas pras notas.
11. "Caminhos" e "Para depois" parecem a mesma coisa pra quem lê o nome.
12. Letras de 7 a 9px no cartão do mês, na estante e no teu ano.
13. O token `--spring` (`globals.css`) passa de 1 e dá quique; se é a personalidade da caneta, fica, mas vale ser uma escolha.

## Para quem é cada parte

- **Amigos e portfólio:** o jornal e o cartão, a estante, a sala, o retrato.
- **Só o dono:** ajustes (sobretudo bastidores e apagar), descobrir, histórico, a semana, caminhos.
- **A conversa** é o produto, mas fala de um histórico só; pra terceiros funciona como vitrine somente leitura. A abertura pra visitantes está sendo feita no PR da Frente 2.

## Perguntas que ficam

- Se o Clássico é o que se compartilha, a porta de entrada de um visitante não deveria ser o jornal em vez da conversa?
- O que um amigo faz no Clássico além de olhar? Marcar o que ouviu é o produto; ver a folha do dono é só a vitrine.
- A semana resolve algo que o jornal (um disco por dia) e o descobrir ainda não resolvem?

## Fora do código

- `.local/prototipos` (3,5 MB) e `.design-sync` estão versionados. Os protótipos são referência viva do Clássico, por isso ficaram; se não precisarem andar com o repositório, dá pra sair do git.
- 27 docs históricos foram pra `docs/archive`, com índice por data.
