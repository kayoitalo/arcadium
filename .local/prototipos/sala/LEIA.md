# O Clássico reformulado, a Sala de Escuta e a Estante

Protótipos feitos em 15/12/2026. Esta nota guarda o que foi decidido, pra quem continuar o trabalho, numa sessão nova ou na nuvem.

## Os protótipos

- O Clássico (rodada 2, a direção escolhida): https://claude.ai/artifact/X6ntNoETDT1CnyCaHng858
- A Sala de Escuta e a Estante (a Sala D é a escolhida): https://claude.ai/artifact/KPucMnJ9NYHZR8m2rxNomD

Os dois artefatos são privados do dono do projeto.

## O que foi pedido de estilo

- Elegante, único, nada genérico: nada de caixas e formas geométricas básicas, de bordas retas padrão nem de drop-shadow genérico.
- `motion/react` (aqui é o `framer-motion` 13 que o app já usa) com spring de verdade, sem `ease-in-out` genérico, e `useMotionValue` em tudo o que segue o mouse.
- A profundidade vem de gradientes de luz, sombras projetadas e filtros SVG, com `feTurbulence` onde há papel ou tinta.
- Os protótipos têm uma mesa de ajuste no canto, com botões de simulação e faders de timing e intensidade. Ela é só do protótipo e não vai pro app.

## O Clássico: decidido

- **A capa:** o estúdio da versão A (a foto da capa, com a retícula que some conforme ouve), mais a luz que segue o mouse devagar e o vinil que dá pra puxar com a mão, da versão B. A C (as chapas de prelo desalinhadas) saiu, porque "dá dor de cabeça".
- **O visor** entra no lugar do player verde do Spotify. É preto e creme, com controles e a barra da faixa. O player oficial só abre quando a pessoa pede.
- **O boletim das faixas** é clicável: dá pra abrir a nota de qualquer faixa, e a que toca ganha uma linha de progresso embaixo.
- **As quebras:** cada pausa marca onde a escuta parou, como um risco vermelho na linha de progresso daquela faixa no boletim. O placar conta quantas foram.
- **A tira de faixas saiu.** O usuário não gostou nem dela dentro do visor nem dos lados do disco vistos de cima, e gostou bem menos desta.
- **O cartão do mês vira.** No verso fica "A tabela do mês": os discos do mês em ordem pela nota que a pessoa deu, com a tacada marcada e os minutos, e embaixo uma linha com o gênero do mês. A tabela por gênero saiu, porque com um disco por dia ela fica vazia.
- **A frente do cartão continua sendo o calendário do app.** Cada dia com edição abre aquela folha só pra ler, as setas voltam até o mês da primeira edição e o dia aberto ganha o contorno da caneta. No protótipo os dias não abrem nada, mas no app isso fica como está.
- **O fechamento:** o carimbo "fechado" bate com tinta falhada e a folha treme.
- **A passagem pra Sala:** "entrar na sala", ou o "ao vivo" do ticker, cobre a página de tinta escura.
- **A caneta** (no app, sempre pelo `usePen`/`PenLayer`) segue duas regras pra não sair do lugar:
  1. O que contorna uma caixa (o placar, o dia de hoje, a capa) mora dentro do próprio elemento, num SVG que estica com ele, e não depende de medida.
  2. O que segue texto de várias linhas (o grifo e o círculo da manchete) mede as linhas do próprio texto e mede de novo quando o bloco dele muda de tamanho ou a fonte chega. A medida espera a animação assentar, com a capa reta.

## A Sala de Escuta: a Sala D

A Sala D junta a tela da B com o encarte da C, e foi a escolhida ("é isso que eu queria").

- **Da B:**
  - a capa no centro como foco;
  - a "nuvem", que é a própria capa desfeita em luz enchendo a sala e respirando enquanto toca (é só movimento, não lê o áudio);
  - a legenda com a faixa e a nota dela, entrando palavra por palavra;
  - a linha fina com as marcas das faixas, clicável;
  - o caderno, que abre por um botão e sobe sozinho no fim do disco.
- **O encarte abre pelo botão ou clicando na capa, e fecha com Esc.** O jeito de abrir depende das imagens do disco:
  - **Com a parte de dentro da capa dupla no Cover Art Archive** (Dark Side): abre como o disco de verdade. A frente gira pela lombada e mostra só as imagens originais. A "folha do amigo" por cima saiu, a pedido dele.
  - **Sem capa dupla** (Kind of Blue): o encarte do Arcadium (faixas, nota da que toca, as três e a ficha) sai da capa com a mola pesada da C.
- **"Virar a capa"** mostra o verso real. Sem verso, mostra a contracapa escrita.
- **O selo real** gira no vinil que sai de lado quando toca, e troca de lado A pra B na metade do disco.
- **O álbum aberto** deita um pouco e segue o mouse.

## A Estante

O usuário gostou muito dela ("incrível") e só pediu a interface mais escura.

- **As lombadas:**
  - a cor sai da paleta da capa;
  - a espessura sai da duração;
  - a altura varia um pouco;
  - o título fica na vertical;
  - os discos ainda não ouvidos ficam no celofane.
- **O hover:** a lombada salta e mostra uma etiqueta com as estrelas e a data, e a cor do disco acende a parede atrás dele.
- **A sala escura:** a parede é quase preta e a madeira é escura, com um foco de luz quente que segue o mouse.
- **O fichário** tem as abas por ano, cor, nota e coleção, e reorganiza a prateleira com divisórias de papelão.
- **O clique:** o disco sai de lado da prateleira, gira de frente como uma caixa de verdade e vira pra mostrar a crítica e o "reouvir na sala".

## As imagens dos discos

Cada peça tem uma ordem de fontes. Primeiro o Cover Art Archive, na edição original. Se faltar, a capa que o Clássico já usa, que é a da edição achada na busca do iTunes (o `artworkUrl`) e serve pra frente. Se ainda faltar, o desenhado.

| Peça | Do Cover Art Archive | Sem ela |
|---|---|---|
| Frente | Front | a capa do Clássico (iTunes) |
| Verso | Back | a contracapa escrita com a ficha técnica |
| Selo | Medium, só de edição em vinil (selo de CD não serve) | o selo na cor da capa |
| Parte de dentro | Other, Booklet ou Liner, com "inside" ou "gatefold" no comentário | o encarte do Arcadium saindo da capa |

**Onde as imagens são usadas:**
- **Na Sala D:** todas as peças.
- **No Clássico:** o verso no "virar capa" e o selo no vinil.
- **Na Estante:** a frente e o verso da caixa.

As imagens não ficam no nosso servidor. O app pede pelo `/api/cover`, que já aceita o Cover Art Archive e o archive.org.

### A busca das edições originais (`edicoes/`)

O `node edicoes/busca.mjs` percorre os 517 discos do `catalog.ts`. Pra cada um ele:
1. acha o álbum no MusicBrainz;
2. lista todas as edições, com formato, data, país e se têm imagens;
3. abre no Cover Art Archive as 6 mais promissoras;
4. escolhe a melhor e grava em `edicoes/edicoes.json`.

Como ele escolhe: prefere vinil, a edição com a data da estreia e quem tem frente, verso, selo e parte de dentro. Guarda também até 3 alternativas, pra revisão. Ele retoma de onde parou, e passar nomes de discos busca só esses (`node edicoes/busca.mjs dark-side`).

Os que ficam sem imagem passam por uma 2ª rodada, mais solta e com os nomes alternativos que o MusicBrainz usa: `node edicoes/busca.mjs --repesca`.

**Resultado (16/12):** 514 dos 517 discos têm imagem, 399 com verso, 222 com selo de vinil e 40 com a parte de dentro da capa dupla. A conferência (`node edicoes/busca.mjs --confere`) trocou quatro discos que tinham caído numa coletânea ou num grupo menor com o mesmo nome: `black-sabbath`, `cartola-1976`, `iowa` e `barter-6`. A folha de contato foi revisada pelo usuário e aprovada sem mudanças, por isso não há `revisao.json`. Sem nada ficaram `non-ducor`, `humanos` e `sub-raca`, que usam a capa do Clássico. Na revisão, os que pedem mais olho são os que caíram em CD ou numa edição de outro ano, como `funk-brasil` (1994 em vez de 1989), `lado-b` (2006 em vez de 2000) e `elis-tom` (edição digital).

A busca roda localmente, porque a sessão na nuvem pode não alcançar o MusicBrainz. O `edicoes.json` já vai commitado.

### A parte de dentro que a busca deixa passar

A busca só aceita como parte de dentro uma imagem cujo comentário diga "inside" ou "gatefold", e muita foto boa vem sem comentário. Dois exemplos:
- **What's Going On, Exile on Main St. e Sabbath Bloody Sabbath** estão marcados no MusicBrainz como capa dupla, e as fotos de dentro vieram sem tipo ou sem comentário.
- **The Miseducation of Lauryn Hill** não tem foto de dentro em nenhuma edição em vinil. O CD americano de 1998 tem as páginas do encarte abertas ("Page 2 & 3"…). Pra disco da era do CD, esse encarte é o lado de dentro que as pessoas conheceram.

Por isso tem uma segunda passada e uma revisão à mão, em três passos:

1. `node edicoes/dentro.mjs` grava em cada disco do `edicoes.json`:
   - **a embalagem** do MusicBrainz;
   - **o tipo:** "dupla", "simples" (capa simples de vinil: o encarte do Arcadium sai por escolha), "cd" ou "?" (ninguém registrou a embalagem);
   - **as candidatas a parte de dentro:** vêm da edição escolhida, das alternativas e de até duas edições em capa dupla do mesmo álbum. Ficam de fora frente, verso, disco, lombada, adesivo, obi e, no CD, a bandeja.

   A passada retoma de onde parou.
2. `node edicoes/revisa.mjs` abre a revisão em http://localhost:4321:
   - cada disco mostra as candidatas, a capa pra comparar e como o disco vai abrir;
   - a foto aberta, com as duas metades, basta num clique; foto de uma metade só pede a esquerda e depois a direita;
   - o tracejado é a sugestão: foto aberta, comentário com "inside", "gatefold" ou "page 2 & 3", e nunca a primeira página do encarte, que mostra a capa;
   - cada clique grava em `edicoes/revisao.json`, na chave `dentro`; "nenhuma serve" grava a lista vazia.
3. `node edicoes/catalogo.mjs` leva a escolha pro `edicoes-originais.busca.ts`: a foto aberta vai em `dentro`; as duas metades, em `dentro` e `dentroDir`. A Sala e a Estante abrem as duas formas.

**Embalagem desconhecida:** muitas edições não têm a embalagem preenchida (Kind of Blue, Revolver, Abbey Road, Pet Sounds). Pra esses, o Discogs marca "Gatefold" no formato quase sempre, mas a API dele pede um token pessoal.

**Onde roda:** na máquina do usuário, porque a nuvem bloqueia o archive.org.

## A capa animada da Apple (em aberto)

Ainda não está decidida. A ideia é usar só na capa grande e só enquanto toca: no Clássico ao vivo e na Sala. Ela pausa com a música, respeita quem desliga animação no sistema e nunca roda em grade (calendário, estante).

Dois cuidados:
- **Cobertura:** não se sabe quantos clássicos têm capa animada. O script que preenche o banco grava `null` quando não tem, e isso responde.
- **Fonte frágil:** a captura lê a página pública da Apple e não é API oficial. Pode quebrar quando a página mudar, e fica numa área cinzenta dos termos de uso. A capa estática é sempre a base.

## Próximos passos

**Tudo num PR só:** o Clássico, a Sala D, a Estante e as imagens dos discos (pedido do usuário em 15/12).

1. **Revisar a busca.** Gerar uma folha de contato a partir do `edicoes.json`, com cada disco e as imagens escolhidas, e corrigir as escolhas erradas. Os brasileiros e os mais raros vão precisar de mais olho.
2. **Virar dado do catálogo.** Transformar o resultado revisado num arquivo ao lado das matérias (por exemplo `src/modules/classics/domain/edicoes-originais.ts`), com a edição e o endereço de cada imagem.
3. **Levar o Clássico pro app**, com as decisões acima, no `src/components/classicos/jornal.tsx`.
4. **Levar a Sala D e a Estante pro app.** A crítica e a nota do caderno vão pro `ClassicReview`, e a fila da Estante são os próximos discos do calendário.

## Como montar os protótipos

Na raiz do repo, com `pnpm install` feito:

```
cd .local/prototipos/sala
node gera-caa.mjs      # baixa as imagens reais (fora do git) e monta src/shared/caa.js
node build.mjs         # dist/classico/index.html e dist/sala/index.html
node serve.mjs         # serve dist/ em http://localhost:4817
```

O Clássico aponta pra Sala pela variável `SALA_URL`: `SALA_URL=<link da Sala> node build.mjs classico`.

## Como o usuário quer trabalhar

- **O merge é dele:** nunca mergear PRs, só preparar e atualizar branches.
- **Protótipos em variantes,** do fiel ao app ao ousado, e ricos.
- **O Spotify é só camada ao vivo.** Nunca vai pra IA, pro histórico base nem pra placar entre pessoas.
- **Textos sem cara de IA explicando.** O tom é de jornal e de amigo, em português.
