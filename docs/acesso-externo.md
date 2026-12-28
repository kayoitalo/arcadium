# Acesso de fora: visita, amigos, público

Status: fase 1 (visita) implementada; fases 2 e 3 planejadas.

O Arcadium nasceu pra uma pessoa só ([ADR 001](adr-001-personal-authentication.md)). Abrir pra fora vai em três
fases, cada uma num PR, porque cada provedor tem uma regra diferente pra quem não é o dono.

| Fase | Quem | O que faz | Depende de |
|---|---|---|---|
| 1 · visita | qualquer pessoa com um link | lê o Arcadium do dono, entrando pelo Clássico | nada além do que já existe |
| 2 · amigos | até uns poucos amigos, por convite | o Clássico de cada um, com jornada própria | marcação manual; Spotify só pra 4 cadastrados à mão |
| 3 · público | qualquer um | conta própria com o Clássico | identidade de verdade, cota por pessoa, sem Spotify |

## Fase 1 · a visita (este PR)

O dono cria um link em **ajustes → visitas**, com nome e validade (um dia, uma semana, um mês ou até revogar). Quem abre
o link vê uma porta explicando de quem é a sala e, ao entrar, cai no jornal do Clássico.

**O que a visita vê:** a conversa, o Clássico (jornal, sala, estante), o que mudou, o retrato, o ano e o histórico.

**O que fica de fora, e por quê:**

| Fora da visita | Motivo |
|---|---|
| o que toca agora (Last.fm, Spotify) e as últimas 12 horas de escuta, em toda tela que conta audições | ninguém de fora deve saber o que o dono está fazendo agora, nem quando está em casa |
| descobrir | cada busca chama provedores e cada resposta ensina o motor: visita mexeria no gosto do dono |
| ajustes, sync, enriquecimento, IA, exportações, apagar | custam cota ou expõem dados brutos |
| notas, favoritas, caderno de amanhã, 2ª edição, "nada a ver" | mudam o estado do dono |
| Spotify da conta do dono no Clássico | o token é dele; a visita só recebe o link público do disco |

**Como funciona:**

- O link carrega 256 bits aleatórios. O banco guarda só o SHA-256 (`VisitorInvite.tokenHash`), como nas sessões.
- Entrar é um `POST` (`/api/auth/visit`), não o `GET` do link: a prévia de link num chat não abre sessão sozinha.
  A página da porta não manda `Referer` e não é indexada.
- A sessão da visita é uma `AppSession` com `inviteId`. Dura um dia, nunca passa da validade do convite, e cai na hora
  quando o convite é revogado ou vence, ou quando a senha do dono muda. O dono abrindo o próprio link continua dono.
- `authorizeApi` é a única porta. Pra visita, só passa o que está em `src/lib/security/visitor-policy.ts`,
  **fechado por padrão**: rota nova fica só com o dono. O teste `visitor-policy.test.ts` lê todas as rotas e cobra
  uma decisão escrita pra cada método; rota nova quebra o teste até alguém decidir.
- Limites no PostgreSQL (valem entre instâncias): 400 chamadas por visita a cada 10 minutos, 40 buscas de foto
  (que vão ao Spotify com as credenciais do app), 30 visitas novas por convite por hora e 300 no total.
  Não usa IP: cabeçalho de IP é forjável, e a sessão e o convite são do servidor.
- As rotas que a visita lê e que tinham efeito colateral ganharam um ramo de visita: a conversa não agenda IA,
  não registra assunto e deixa de fora a leitura do último dia e a prova que data uma música das últimas 12 horas; o histórico, o retrato e as estatísticas cortam as últimas
  12 horas.
- **No Clássico a visita só lê.** Quem abre o dia, fecha a conta, anuncia o de amanhã e guarda as voltas é o dono. Se ele
  ainda não abriu o jornal de hoje, a visita lê a última edição. Nada vai a provedor, e as últimas 12 horas não entram
  nem no placar, nem nas voltas, nem na 2ª edição que acabou de sair.

**Deploy:** a migração `20261219000000_visitor_invites` é aditiva (uma tabela nova e uma coluna nula em `AppSession`).
Nada novo no ambiente.

## Fase 2 · o Clássico dos amigos

Decidido com o dono: o amigo não usa o resto do app, só o Clássico, com a mesma jornada (um disco por dia),
individual. A ordem é a dele: sai dos cadernos que ele escolheu e do que ele já ouviu, e pode ser diferente da do dono.

- **Quem é o amigo:** um leitor convidado, com `User` próprio criado pelo convite. O esquema já é por `userId`
  (`ClassicDay`, `ClassicReview`, `ClassicFavorita`, `ClassicVolta`), então o jornal dele não toca no do dono.
- **Entrada com guia:** uma introdução ao Clássico e um guia por gênero. Nem todo mundo topa todos os estilos: o
  amigo escolhe os cadernos que quer (rock, soul, brasil…), e a mistura sorteia só entre eles.
- **Sem histórico de escuta, ele marca o que ouviu:** faixa por faixa ou "ouvi inteiro". O progresso, a estante, as
  coleções e a repescagem funcionam igual. É o que destrava a fase sem provedor nenhum. Marca no
  jornal e na Sala; num disco que já passou, a marca vira uma volta de hoje, e o que faltava fecha o disco.
- **O disco no Spotify sem conta nenhuma:** o link sai da busca com as credenciais do app, até 6 por hora por convite;
  sem resultado (ou no teto), fica um link pra busca do próprio Spotify. Nada da conta do dono passa por ali.
- **Depois, o Spotify conta por ele:** login com Spotify pros 4 amigos que cabem no modo de desenvolvimento
  (5 usuários contando o dono), cadastrados à mão no painel. O ListenBrainz é a alternativa aberta pra quem já faz
  scrobble lá.

## Fase 3 · público, se um dia

O que precisa existir antes:

- **Identidade:** login com recuperação e conta por pessoa (o ADR 001 já aponta pra um provedor de identidade).
- **Spotify fora do caminho principal:** a cota estendida não está ao alcance de um projeto pessoal. O público usa
  marcação manual ou ListenBrainz.
- **Cota por pessoa:** a IA já é opcional; no público, o Clássico não depende dela (as matérias são escritas e
  versionadas no repositório).
- **Custo:** Neon e Vercel no plano gratuito aguentam a visita; público pede medir antes.

## Provedores e o que cada um permite

| Provedor | Pro dono | Pra amigos e público | Limite que pesa |
|---|---|---|---|
| Last.fm | histórico (desde 1º/dez/2026, `user.getRecentTracks` pede Pro na conta da chave) | não serve: cada pessoa precisaria de Pro | Pro por conta |
| ListenBrainz | histórico e lançamentos | aberto e gratuito; cada um com o seu usuário e token | escuta só chega se a pessoa já faz scrobble lá |
| Spotify | fotos (credenciais do app) e conta (OAuth) | modo de desenvolvimento: até 5 usuários cadastrados à mão, dono com Premium; desde jul/2026 a cota é por conta de desenvolvedor, somando todos os apps | cota estendida só pra organizações grandes |
| Apple Music | — | MusicKit pede a assinatura do Apple Developer Program; as tocadas recentes vêm sem o horário de cada uma (a confirmar), o que não fecha o "de uma tacada" | conta de desenvolvedor paga |
| Gemini | as leituras | não entra no Clássico; a visita não dispara | `AI_DAILY_LIMIT` (12/dia hoje) |
| MusicBrainz + Cover Art Archive | metadados e capas originais | igual pra todos, por cache | 1 consulta por segundo |
| iTunes Search | capas, prévias, faixas | igual pra todos, por cache | ~20 por minuto |

Fontes do Spotify: o anúncio [Web API quota updates for Development Mode](https://developer.spotify.com/blog/2026-07-23-web-api-quota-updates)
(jul/2026). O limite de 5 usuários e a regra da cota estendida vêm de resumos de terceiros; confirmar no painel
antes da fase 2.
