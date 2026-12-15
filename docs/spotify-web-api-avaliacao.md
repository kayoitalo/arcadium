# Spotify Web API: o que dá pra aproveitar (avaliação de 14/12/2026)

Leitura da referência inteira do tier **Personal** (a especificação OpenAPI oficial, `open-api-schema-personal.yaml`, lida por inteiro), comparada com a do tier Business, mais as páginas de tiers, changelogs de 2026, Embeds (iFrame API), Web Playback SDK, a [Developer Policy](https://developer.spotify.com/policy) (vigente a partir de 07/01/2027) e os [Developer Terms](https://developer.spotify.com/terms) (atualizados em 08/12/2026). Nada foi ativado; é um mapa pra decidir.

## Os dois tiers

| | Personal (onde todo app começa) | Business |
|---|---|---|
| Quem usa | o dono + até **5** usuários cadastrados à mão | qualquer usuário do Spotify |
| Exigência | o dono com Premium | empresa registrada, verificação (KYB) e aprovação da integração; o piso de 250 mil MAU caiu em dez/2026 |
| Limites | cota por conta de desenvolvedor (números não publicados) + rate limit; 429 com `QUOTA_EXCEEDED` | rate limit por endpoint |
| Busca | até 10 resultados por tipo (padrão 5) | até 50 (padrão 20) |

Em dez/2026, "Development Mode" virou Personal e "Extended Quota" virou Business. Em jul/2026, o limite de apps por conta subiu de 1 pra 25, com a cota somada entre eles.

## O inventário do Personal (55 chamadas)

**Catálogo** (álbuns, artistas, faixas, shows, episódios, audiolivros, capítulos): pegar um ou vários, faixas de um álbum, álbuns de um artista. O álbum traz `label`, `copyrights`, `release_date`, `total_tracks` e `external_ids` (UPC/EAN); a faixa traz `track_number`, `disc_number`, `duration_ms` e ISRC.
**Busca**: `GET /search`, com filtros `artist:`, `album:`, `track:`, `year:`, `isrc:`, `upc:`, `genre:`, `tag:new`, e o novo `best_match` (um só melhor resultado entre os tipos).
**Biblioteca**: `GET /me/tracks`, `/me/albums`, `/me/shows`, `/me/episodes`, `/me/audiobooks`; salvar e tirar tudo por `PUT|DELETE /me/library` (até 40 URIs, inclusive seguir artista e playlist); `GET /me/library/contains`.
**Player**: estado (`/me/player`), o que toca agora (`/currently-playing`, com `progress_ms`, `is_playing` e o `context` — álbum, playlist), aparelhos, fila, **tocadas recentes** (`/recently-played`, até 50, cursores `after`/`before` em ms, cada item com `played_at`, a faixa inteira e o `context`), e os comandos (tocar, pausar, pular, buscar posição, repetir, volume, aleatório, pôr na fila). Os comandos exigem Premium.
**Playlists**: ler, criar (`POST /me/playlists`), editar, itens (`/playlists/{id}/items`), capa.
**Usuário**: perfil próprio (`/me`, sem e-mail nem país), **top artistas e faixas** (`/me/top/{type}`, por afinidade em ~4 semanas, ~6 meses ou ~1 ano), artistas seguidos.

## O que não existe mais no Personal

- Em artistas: `genres`, `popularity` e `followers`. Em faixas: `popularity`, `linked_from` e `preview_url`.
- Chamadas: top tracks do artista, artistas relacionados, recomendações, audio features e audio analysis (estas também obsoletas no Business), novidades (`/browse/new-releases`), categorias, perfil e playlists de **outro** usuário.
- As rotas antigas de biblioteca e de `/playlists/{id}/tracks` viraram `/me/library` e `/playlists/{id}/items`. O Arcadium já usa as novas, e a busca já pede no máximo 10.

## A política marcada em cada chamada

A própria especificação diz quais regras valem pra cada endpoint:

- **Álbuns e artistas**: não baixar; não alterar a imagem (nada de cortar ou sobrepor na capa); atribuir com link de volta ao Spotify e o logo.
- **Faixas, playlists e busca**: as mesmas, mais **"não usar pra treinar nem alimentar modelo de IA"**.
- **Player, inclusive as tocadas recentes**: não fazer streaming comercial, não alterar o áudio, não sincronizar com mídia visual, não transmitir pra ouvintes passivos.

E, valendo pra tudo (Policy e Terms): nada de métricas de audiência derivadas, estatísticas de uso ou comparação entre usuários (Policy III.13); nada de banco persistente de conteúdo do Spotify (Terms IV.3.1.1); apagar tudo em 5 dias quando a pessoa desconecta (V.8); fora o mostrar de volta à própria pessoa, uso só com consentimento explícito (V.4).

## O que dá pra aproveitar

Em ordem de valor pro que o Arcadium já é.

1. **Clássico, contagem verificada** — `recently-played` traz o que o `dayProgress` precisa, com dois ganhos: o ID do álbum e o `track_number` casam a faixa sem comparar título, e o `context` diz se a pessoa tocou **o disco** (álbum como contexto) ou a faixa solta. Ressalvas: só as últimas 50 (tem que ler a cada visita e guardar o mínimo pelo tempo do dia); o resultado é mostrado à própria pessoa (V.4 permite); um placar entre pessoas esbarra na III.13.
2. **Clássico ao vivo** — `currently-playing` mostra "faixa 4 de 12, 2:31" enquanto a pessoa ouve, sem esperar sincronização.
3. **Clássico, ação** — "pôr na tua biblioteca" (`PUT /me/library` com o álbum) e "tocar no teu Spotify" (`PUT /me/player/play` com o álbum como contexto; só Premium).
4. **Embed (iFrame API)** — toca o disco do dia na própria página, sem login no app e, pelo que as páginas mostram, sem passar pela API nem pelo limite de 5. Emite `playback_update` com posição, duração e pausa, e `playback_started` a cada faixa. **Não confirmado**: se quem é Free ou não está logado ouve a faixa inteira ou 30 s, e se os termos dos widgets (de 2014) permitem contar o progresso por esses eventos. É o candidato mais forte pra um Clássico público e precisa de teste.
A edição do disco (faixas e durações) continua vindo do iTunes/MusicBrainz porque fica guardada em `ClassicDay.edition`, e a IV.3.1.1 veta guardar conteúdo do Spotify. O Clássico não usa mais IA (todo disco do catálogo tem matéria escrita à mão), então a marca de IA das faixas deixou de pesar aqui. Do Spotify, só o ID do álbum, pra ligar os botões.

5. **Casamento de faixas** — a busca com `isrc:`/`upc:` e `best_match` deixa a exportação de playlists mais certeira. A busca carrega a marca de IA: o resultado não entra em prompt.
6. **Top e biblioteca** — `/me/top` e a biblioteca descreveriam bem o gosto, mas usá-los pra recomendar ou pra leitura do Gemini é exatamente o que a III.13 e a marca de IA vetam. Só pra mostrar de volta.

## O que não muda

O histórico continua vindo do ListenBrainz/Last.fm, e as leituras continuam sem dado do Spotify. O Spotify não substitui a base: só 50 tocadas, nenhum histórico antigo, gênero e popularidade fora do Personal, e as regras de IA, métricas e armazenamento. Ele serve como entrada opcional e ao vivo, mostrada à própria pessoa.

## Ponto a revisar no que já existe

O retrato desenha a caneta em volta da foto do artista, que vem do Spotify. A regra de "não alterar o visual" fala de capa de álbum; vale conferir se a caneta passa por cima da imagem ou só em volta dela.

## O teste no Clássico (14/12/2026)

- **Permissões novas** (`CLASSIC_SCOPES`): tocadas recentes, tocando agora, estado do player, controlar o player e mexer na biblioteca. Quem já conectou vê "reconectar" nos ajustes e na folha.
- **O disco no Spotify** é procurado uma vez por dia pelo token do app (`spotifySearchAlbums` + `pickSpotifyAlbum`), sem precisar da conta da pessoa. Fica em `ClassicDay.spotify` só o ID, a URI e o link.
- **A contagem**: a cada visita, as últimas 50 tocadas do Spotify que são faixas do disco do dia entram no dia como `{ índice, hora }` (nada de nome, nada de outra faixa) e somam ao histórico sem duplicar o que o ListenBrainz já trouxe. Assim o dia ainda conta depois que as 50 passaram, e quem só tem o Spotify também fecha o dia.
- **Ao vivo**: com a aba à vista, a folha pergunta a cada 20 s o que toca (`/api/classics/spotify`). A faixa e a posição saem exatas, e quando uma faixa termina a folha lê de novo pra contar ela.
- **Tocar e guardar**: "tocar no Spotify" começa da faixa que falta (só Premium; sem aparelho aberto, a folha diz isso), "guardar no Spotify" põe o disco na biblioteca, "abrir no Spotify" é o link de atribuição.
- **Ouvir aqui**: o player embutido do Spotify, que não precisa de conta ligada. É a sonda do Clássico público.
- **Desconectar** apaga na hora o que veio do Spotify pro Clássico (os termos dão 5 dias); o placar dos dias fechados fica.
- **Sem IA no Clássico**: os 517 discos do catálogo têm matéria escrita à mão, então a chamada ao Gemini saiu. As colunas `story` e `storyStatus` de `ClassicDay` ficaram sem uso; apagá-las é uma migração à parte.

## O Clássico público

- Em dez/2026 o Business **perdeu o piso de 250 mil usuários ativos**: agora pede empresa verificada (KYB) e a aprovação da integração. Com um CNPJ, pedir o acesso deixou de ser fora de alcance.
- O pedido descreve a integração, e é aí que a III.13 pesa: cada pessoa ver a própria contagem é mostrar de volta (V.4); um placar entre pessoas ou "12 fecharam hoje" é métrica derivada entre usuários. O coletivo teria que nascer de outra fonte (marcação da própria pessoa, ListenBrainz) ou ficar de fora do pedido.
- O player embutido não usa a API nem a conta da pessoa, então vale pra qualquer um desde já. Falta saber se ele toca as faixas inteiras pra quem não está logado e se os termos dos widgets deixam contar a escuta pelos eventos dele (`playback_update`, `playback_started`).

## A confirmar com teste real

- Se o `played_at` das tocadas recentes é o começo ou o fim da faixa. O código trata como fim (começo = `played_at` − duração); comparar com a hora que o ListenBrainz grava pra mesma tocada.

- Se `recently-played` responde normalmente pros 5 usuários do Personal, e o tempo mínimo de escuta pra uma faixa aparecer (a página não diz).
- Se o embed toca as faixas inteiras pra quem é Free ou não está logado.
- A página de User Management, que não foi lida.
