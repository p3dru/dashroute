# Rotas em Ruas Reais (Sem Backend)

## A Resposta à Sua Dúvida
**Sim, é perfeitamente possível e incrivelmente poderoso!** 

Não precisamos criar o *nosso* próprio backend para isso, mas o Frontend precisará consumir um backend de terceiros via API Rest. Para calcular o sentido das ruas (mão única, contramão) e a malha viária real, usamos o que chamamos de **Routing Engine**. 

Como queremos manter isso 100% no Frontend sem custos, podemos usar o **OSRM (Open Source Routing Machine)**. Eles têm uma API pública e gratuita chamada *OSRM Demo Server* que resolve exatamente esse problema sem precisar de chave de API.

Para fazer o TSP funcionar em ruas reais, o processo muda para 3 etapas:
1. **Matriz de Distâncias**: Em vez de usar matemática pura (fórmula de Haversine em linha reta), o Web Worker faz um `fetch()` na API do OSRM enviando todos os seus pontos e pedindo uma tabela de tempo de viagem real pelas ruas.
2. **Cálculo TSP**: O nosso algoritmo do Vizinho Mais Próximo agora usará essa tabela real de tempo/ruas para decidir qual o melhor ponto seguinte.
3. **Desenho Real (Snap to Roads)**: Por fim, fazemos outro `fetch()` pedindo a "geometria da rota", que nos devolverá o desenho perfeito fazendo as curvas nas ruas no mapa, que será renderizado no MapLibre.

---

## User Review Required

> [!IMPORTANT]
> A utilização da API pública do OSRM tem limites de taxa (rate limits) se abusada, mas para o escopo do nosso dashboard e número de pontos (ex: ~15 a 20 pontos), ela funcionará perfeitamente e gratuitamente. Concorda em seguirmos com o OSRM público?

## Open Questions

- Como o percurso real será desenhado nas ruas, você prefere manter a linha azul original, ou quer que a rota tenha a cor adaptada à duração (ex: cor diferente para demonstrar o fluxo/tempo)?

---

## Proposed Changes

### APIs e Comunicação Externa
- **Nenhuma nova dependência NPM necessária**. Vamos utilizar a API nativa `fetch` do navegador.
- Os endpoints a serem utilizados:
  - `http://router.project-osrm.org/table/v1/driving/...` (Para obter a matriz de tempo/distância real).
  - `http://router.project-osrm.org/route/v1/driving/...` (Para obter o caminho exato nas ruas e a polilinha).

### Lógica (Worker & Composables)

#### [MODIFY] [tspWorker.ts](file:///home/p3dru/pessoal/dashboard_rotas/src/workers/tspWorker.ts)
- A fórmula de `Haversine` (linha reta) será removida.
- O Worker fará uma requisição assíncrona (`fetch`) para a API Matrix do OSRM para obter a matriz de distâncias.
- A função `optimizeRoute` será refatorada para ser `async` e cruzar a lógica do Vizinho Mais Próximo baseada nos "segundos" de viagem retornados pela API (não mais distância linear).
- O Worker então chamará a API Route do OSRM, passando as coordenadas já na melhor ordem, recebendo a string de geometria (Encoded Polyline) codificada pela API.

#### [MODIFY] [useRouteOptimizer.ts](file:///home/p3dru/pessoal/dashboard_rotas/src/composables/useRouteOptimizer.ts)
- Instalação e uso da biblioteca `@mapbox/polyline` (ou função pura no worker) para decodificar a string de rota recebida do OSRM em arrays numéricos que o MapLibre entende.
- O retorno `OptimizationResult` ganhará a propriedade de `geometry` (linhas desenhadas nas ruas).

### Componentes de UI

#### [MODIFY] [MapViewer.vue](file:///home/p3dru/pessoal/dashboard_rotas/src/components/MapViewer.vue)
- Na função `renderRoute()`, em vez de desenhar uma linha reta de ponto A a ponto B, passaremos o array decodificado com a silhueta das ruas retornado pelo OSRM.
- A rota deixará de ser pontilhada/tracejada e passará a ser uma linha contínua, simulando aplicativos como Google Maps/Waze.

## Verification Plan

### Manual Verification
1. Ao clicar em "Otimizar Rota", verificar a aba "Network" no DevTools para certificar que as requisições `table` e `route` foram feitas ao OSRM.
2. Visualizar no mapa 3D se a rota azul parou de cruzar os quarteirões "por cima dos prédios" e passou a respeitar perfeitamente o traçado cinza das rodovias e avenidas do mapa (snap to road).
3. Confirmar que o cálculo de "Distância Total" diminuiu a margem de erro, já que reflete curvas, balões e sentidos obrigatórios.
