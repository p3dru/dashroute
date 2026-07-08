# Upgrade para Mapas 3D e Gestão Manual de Coordenadas

Este plano aborda suas duas perguntas: a troca do renderizador de mapas para suporte 3D e a criação de um sistema de cadastro de coordenadas 100% no Frontend (Vue), provando que não precisamos de um backend (Nuxt) para regras de negócio e persistência local.

## Resposta às suas dúvidas (Contexto)

1. **Sobre o "libregs" (MapLibre GL JS)**: Acredito que você quis dizer **MapLibre** (o fork open-source do famoso Mapbox GL). Sim! É perfeitamente possível e muito superior ao Leaflet quando falamos de mapas vetoriais, 60fps, pitch (inclinação da câmera), renderização de prédios em 3D e topografia. 
2. **Sobre mapear coordenadas apenas no Vue (Sem Nuxt)**: Sim, absoluto! O Vue (seu lado cliente) tem acesso total ao estado da aplicação e ao armazenamento do navegador. Podemos criar um formulário para você digitar as coordenadas (ou adicionar clicando no mapa) e salvar isso no `localStorage` do navegador. Assim, mesmo se você fechar a aba, suas coordenadas continuarão lá, sem precisar de banco de dados ou servidor.

---

## User Review Required

> [!IMPORTANT]
> Avalie as mudanças propostas abaixo. A troca do Leaflet pelo MapLibre exigirá uma refatoração completa do componente `MapViewer.vue`.

## Open Questions

- Você prefere inserir os pontos **clicando diretamente no mapa** 3D, **digitando as coordenadas** em um formulário na barra lateral, ou ambas as opções?
- Para o visual do mapa 3D, você deseja um estilo mais "Dark" (combinando com o dashboard escuro) ou "Satellite/Satélite"?

---

## Proposed Changes

### Dependências
Vamos remover o Leaflet e introduzir o MapLibre.
- **[REMOVE]** `leaflet`, `@types/leaflet`
- **[NEW]** `maplibre-gl` (Motor de renderização 3D super rápido baseado em WebGL).

### Lógica (Composables)

#### [MODIFY] [useRouteOptimizer.ts](file:///home/p3dru/pessoal/dashboard_rotas/src/composables/useRouteOptimizer.ts)
- Adicionar função `addPoint(lat: number, lng: number)`.
- Adicionar função `removePoint(id: string)`.
- Adicionar função `clearPoints()`.
- Implementar a funcionalidade de ler e gravar o array `points` no `localStorage` usando um `watch` profundo.

### Componentes de UI

#### [MODIFY] [MapViewer.vue](file:///home/p3dru/pessoal/dashboard_rotas/src/components/MapViewer.vue)
- Substituir toda a lógica do Leaflet pela API do **MapLibre GL JS**.
- Configurar o `pitch` (inclinação) e `bearing` (rotação) iniciais para dar o efeito 3D imediato.
- Habilitar a camada de **Extrusão 3D** (prédios renderizados em 3D).
- Adicionar evento de clique no mapa para capturar a coordenada exata (`lngLat`) e disparar o `addPoint`.
- Atualizar a lógica de desenhar a Rota (Polyline) e os Marcadores usando a API de fontes geojson do MapLibre, que é incrivelmente mais performática.

#### [MODIFY] [App.vue](file:///home/p3dru/pessoal/dashboard_rotas/src/App.vue)
- Atualizar a *Sidebar* para incluir uma lista dos pontos de coleta atuais.
- Adicionar botões de "Remover" (ícone de lixeira) ao lado de cada ponto listado.
- Adicionar um aviso: "Clique no mapa para adicionar pontos personalizados".

## Verification Plan

### Manual Verification
1. Abrir a aplicação e confirmar que o mapa agora está inclinado e exibe modelagem 3D.
2. Clicar em qualquer lugar do mapa e verificar se um novo marcador aparece e a Sidebar atualiza instantaneamente com a nova coordenada.
3. Atualizar a página (F5) e confirmar que os pontos marcados não sumiram (Persistência Frontend).
4. Clicar em "Otimizar Rota" e confirmar que o Web Worker (TSP) ainda consegue ler e traçar a linha em 3D pelo MapLibre.
