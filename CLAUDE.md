# Orbit

App para organizar a vida na faculdade: calendário com provas e trabalhos, criação de questões de estudo, upload de arquivos importantes, entre outras funcionalidades.

O autor está começando em projetos do zero. Converse sempre em **português (pt-BR)**, explique o porquê das decisões e evite jargão sem explicação.

## Stack

- **Frontend** (`client/`): React + TypeScript + Vite + Tailwind CSS v4
- **Backend** (`server/`): Node + Express + TypeScript (executado com `tsx`)
- **Banco de dados**: PostgreSQL 18 local (porta 5432, banco `orbit`), visualizado pelo DBeaver
- **Acesso ao banco no código**: Prisma Client (com `@prisma/adapter-pg`)

## Estrutura

```
orbit/
├── CLAUDE.md
├── migrations/          # migrations SQL escritas à mão (ver regras abaixo)
├── client/              # frontend
│   ├── public/          # favicon.svg etc.
│   └── src/
│       ├── components/  # componentes reutilizáveis (ex.: Logo.tsx)
│       ├── App.tsx
│       └── index.css    # tema do Tailwind (cores, fontes)
└── server/              # backend
    ├── prisma/schema.prisma
    ├── prisma.config.ts
    ├── src/
    │   ├── index.ts         # rotas da API (prefixo /api)
    │   ├── lib/prisma.ts    # conexão única com o banco
    │   └── generated/       # código gerado pelo Prisma (não editar, não versionar)
    ├── uploads/             # arquivos enviados (não versionar)
    ├── .env                 # senha do banco (NUNCA versionar)
    └── .env.example
```

## Comandos (rodar na raiz `C:\orbit`)

- `npm run dev:client`: só o frontend em http://localhost:5173
- `npm run dev:server`: só o backend em http://localhost:3333
- `npm run dev`: os dois juntos (usa o `concurrently`)

O Vite repassa toda requisição `/api/*` do frontend para o backend (proxy em `client/vite.config.ts`).

## API e dados

- **Todos os dados do usuário ficam no banco**, nunca em localStorage ou cookies. O frontend lê e grava pela API (`client/src/lib/api.ts`).
- **Ainda não existe login.** O backend usa um usuário padrão (`usuario@orbit.local`), criado automaticamente na primeira requisição (`server/src/lib/currentUser.ts`). Toda rota filtra os dados pelo usuário atual.
- **Rotas ficam em `server/src/routes/`**, uma por recurso:
  - `GET` e `PUT /api/time-window`: janela de horário do dia.
  - `GET`, `POST`, `PUT /:id` e `DELETE /:id` em `/api/classes`: aulas da rotina semanal.
  - `GET /api/events?from=AAAA-MM-DD&to=AAAA-MM-DD`, `POST`, `PUT /:id` e `DELETE /:id` em `/api/events`: eventos do calendário.
  - `/api/notes` (Lousa):
    - `GET`, `POST` e `GET`, `PATCH` e `DELETE` em `/:id`: anotações;
    - `POST /:id/pages`, `PUT /:id/pages/:pageId` (`{ strokes, elements }`) e `DELETE /:id/pages/:pageId`: folhas.
    - `POST /:id/images` (o arquivo da imagem, não JSON) e `GET /:id/images/:imageId`: imagens.
    - Os traços à mão ficam em `note_pages.strokes` e os elementos editáveis (imagem, texto, forma) em `note_pages.elements`, ambos jsonb, em coordenadas de uma folha virtual de 1000×1414 (proporção A4).
    - As imagens ficam na tabela `note_images` (bytea), reduzidas para no máximo 1600 px antes do envio.
    - O desenho é compartilhado entre a tela e o PDF (`client/src/lib/board.ts`).
  - `GET`, `POST` (`{ url, folderId? }`), `PATCH /:id` (`{ folderId }`, para mover de pasta) e `DELETE /:id` em `/api/videos`: biblioteca de vídeos do YouTube.
  - `GET` e `PUT /api/videos/:id/notes` (`{ notes }`): bloco de notas do vídeo, até 200.000 caracteres. As notas não vêm na lista de vídeos (`omit`), só ao abrir o vídeo.
  - `/api/flashcards`: `GET /summary`, `GET /due?folder=all|manual|none|<id>`, `POST` (`{ question, answer }`) e `POST /:id/review` (`{ grade: again|hard|good|easy }`).
    - Os flashcards nascem das linhas `pergunta :: resposta` das notas dos vídeos ou são criados à mão na aba Revisão (`video_id` nulo). A sincronização das notas não mexe nos criados à mão.
    - O backend sincroniza os flashcards **dentro da mesma transação** que salva a nota (`server/src/lib/flashcards.ts`). A pergunta normalizada (`question_key`) identifica o flashcard: mudar só a resposta mantém o progresso.
    - O agendamento é um SM-2 simplificado. Um flashcard fica disponível a partir da meia-noite do dia em que vence.
    - A leitura das linhas `::` existe também no frontend (`client/src/lib/flashcards.ts`), só para mostrar a lista no player. As duas versões precisam seguir a mesma regra.
  - `GET`, `POST` e `PATCH /:id` (`{ name }`) e `DELETE /:id` em `/api/video-folders`: pastas de vídeos.
    - Cada vídeo fica em uma pasta, ou em nenhuma (`folder_id` nulo = "Sem pasta").
    - Excluir uma pasta não apaga os vídeos: eles voltam para "Sem pasta".
    - O backend extrai o código do vídeo do link (`server/src/lib/youtube.ts`) e busca título e canal no oEmbed do YouTube, que é público e não precisa de chave.
    - O player usa o domínio `youtube-nocookie.com`, com `enablejsapi=1`.
    - O app controla o player pela IFrame Player API do YouTube (`client/src/lib/youtubePlayer.ts`).
    - Marcações de tempo nas notas (`[mm:ss]` ou `[h:mm:ss]`) ficam no próprio texto da nota e levam o vídeo até aquele momento.
  - `/api/resume` (Currículo):
    - `GET` e `PUT` (`{ content }`): o formulário inteiro, em `resumes.content` (jsonb). Cada usuário tem no máximo um currículo.
    - `GET`, `PUT` (o arquivo da foto, não JSON) e `DELETE` em `/photo`: foto opcional, sempre em JPEG e recortada no navegador.
    - O backend aceita campos vazios, porque o currículo é salvo aos poucos. O que é obrigatório para baixar fica em `client/src/lib/resume.ts`.
    - O PDF é gerado no navegador (`client/src/lib/resumePdf.ts`) com o texto escrito direto no arquivo, não como imagem, para continuar selecionável.
    - O PDF e a prévia em tempo real usam o mesmo cálculo de posições (`client/src/lib/resumeLayout.ts`). Mudanças no visual do currículo são feitas lá.
  - `GET /api/solar-system` (Sistema solar do semestre, só leitura):
    - Não existe tabela de matérias. A ligação é feita pelo nome, em `server/src/lib/solarSystem.ts`, sem migration: aulas com o mesmo nome formam uma matéria. "Estágio" não vira planeta.
    - Um evento conta como prova se o título tiver uma palavra como "prova", "P1", "trabalho" ou "apresentação". Ele pertence à matéria se citar todas as palavras do nome dela. Abreviações valem ("Eng." = "Engenharia").
    - Um flashcard pertence à matéria citada no nome da pasta do vídeo ou, se a pasta não ajudar, no título do vídeo. Os criados à mão ainda não têm matéria e ficam fora do domínio.
    - Domínio de um flashcard: intervalo de revisão ÷ 21 dias, no máximo 1. Nunca revisado vale 0 e atrasado vale metade.
    - A resposta informa em `unlinked` quantas provas e flashcards não foram ligados a nenhuma matéria, e a tela mostra isso ao usuário.
- **Validação:** o backend sempre valida a entrada, mesmo que o frontend já valide, e responde `400` com `{ error: "mensagem em português" }`.

## Migrations do banco

As migrations são **arquivos SQL escritos à mão**. Elas são a fonte da verdade da estrutura do banco.

- **Pasta**: `migrations/`, na raiz do projeto.
- **Nome do arquivo**: `NNN_descricao_curta_em_ingles.sql`, com número de 3 dígitos sequencial e descrição em inglês, em `snake_case`. Exemplos: `001_create_initial_tables.sql`, `002_add_grade_to_questions.sql`.
- **Toda migration começa com `BEGIN;` e termina com `COMMIT;`**. Assim, se algo falhar no meio, nada é aplicado pela metade.
- **Nunca editar uma migration que já foi aplicada.** Para corrigir ou mudar algo, crie uma nova migration com o próximo número.
- Uma migration deve fazer **uma mudança coerente**, descrita no nome do arquivo.
- **Nada é executado automaticamente no banco.** O autor roda cada migration **manualmente no DBeaver**. Claude só escreve o arquivo `.sql`: nunca executa migrations, `prisma migrate`, `prisma db push` ou qualquer comando que altere o banco. Não existe script nem ferramenta para aplicar migrations.
- **Não usar `prisma migrate` nem `prisma db push`**: além da regra acima, o `prisma migrate` gera migrations no formato próprio do Prisma, com pastas e timestamps, e isso conflita com estas regras.
- **Depois que o autor aplicar uma migration**, mantenha o `server/prisma/schema.prisma` igual ao banco e regenere o client com `npx prisma generate` (na pasta `server`). O `schema.prisma` serve só para gerar os tipos do Prisma Client e não cria tabelas.
- **Dados não vão em migrations.** Elas só mudam a estrutura do banco. Dados iniciais, como o usuário padrão, são criados pelo backend.

Modelo de migration:

```sql
BEGIN;

-- comandos aqui

COMMIT;
```

### Convenções do banco

- Nomes de tabelas e colunas em inglês e em `snake_case`. Tabelas no plural (ex.: `subjects`, `events`).
- Chave primária `id` do tipo `uuid` com `DEFAULT gen_random_uuid()`.
- Toda tabela tem `created_at timestamptz NOT NULL DEFAULT now()`.
- Chaves estrangeiras com o nome `<tabela_no_singular>_id` (ex.: `subject_id`), sempre com `REFERENCES` e regra de `ON DELETE` explícita.

## Convenções de código

- TypeScript em modo `strict`, sem `any`.
- Nomes de variáveis, funções, arquivos e rotas em **inglês**. Textos que aparecem para o usuário e comentários em **português**.
- Rotas da API sempre começam com `/api`.
- Componentes React em PascalCase, um por arquivo, dentro de `client/src/components/`.
- Estilização com classes do Tailwind. Usar as cores do tema (`bg-ink`, `text-brand`...) em vez de valores soltos.

## Design

- **Cor principal** (`brand`): `#5ad1ec`, azul claro puxado para o verde-água. Variante escura (`brand-dark`): `#2fa9c6`.
- **Fundo** (`ink`): `#0b0d10`, quase preto. Superfícies e cartões (`ink-light`): `#14181d`.
- **Texto**: branco. Texto secundário em `text-white/70`.
- **Fonte**: Outfit (Google Fonts), aplicada via `font-display`. JetBrains Mono (`font-mono`) para rótulos técnicos e arte ASCII.
- **Títulos de destaque**: grandes, em negrito e com letras juntas (`tracking-[-0.02em]`).
- **Rótulos técnicos**: `font-mono`, maiúsculos, com um `•` na cor `brand` na frente (ex.: "• ORBIT").
- **Saturno de fundo** (`client/src/components/SaturnBackground.tsx`): fundo da Home, realista, grande e cortado pela borda da tela, em tons de azul do tema e parado. É desenhado com WebGL, sem imagem e sem biblioteca. A Home não tem rolagem.
- **Sistema solar** (`client/src/pages/solar/SolarScene.tsx`): aba própria, desenhada em SVG. O Sol é o dia de hoje e cada matéria é um planeta na cor da aula. A distância até o Sol mostra os dias até a prova, em escala logarítmica, o brilho mostra o domínio dos flashcards e o tamanho mostra as horas de aula por semana. Os cálculos ficam em `client/src/lib/solarSystem.ts`. A lista ao lado repete os dados em texto. Os planetas param sob o mouse e com `prefers-reduced-motion`.
- **Logo**: "orbit" todo em minúsculo, "or" branco e "bit" na cor `brand`. O "o" tem um anel de Saturno inclinado a 45°, com a metade de trás atrás da letra e a da frente por cima. Componente: `client/src/components/Logo.tsx`.
- **Favicon**: o "o" com anel sobre um quadrado `ink` com cantos arredondados (`client/public/favicon.svg`).

## Segurança

- `server/.env` nunca vai para o Git, porque contém a senha do banco. Variáveis novas também devem ser adicionadas ao `.env.example`, sem os valores reais.
- O frontend nunca acessa o banco diretamente. Todo acesso passa pela API em `server/`.

## Git

- O repositório remoto é `https://github.com/otavioscalari1/orbit.git` e a branch principal é `main`.
- Só fazer commit ou push quando o autor pedir.
