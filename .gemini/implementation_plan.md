# Dashboard de Otimização de Rotas (Frontend)

Concluímos a camada lógica (Worker + Composable). Agora o foco é a Interface de Usuário (UI), garantindo que ela seja performática, bonita e perfeitamente integrada aos estados do Vue.

## User Review Required

> [!IMPORTANT]
> Verifique se as dependências escolhidas e a estrutura visual propostas estão alinhadas com o que você imaginou para o dashboard.

## Open Questions

- Você tem preferência por um tema claro (Light Mode) ou escuro (Dark Mode) por padrão? (Vou adotar um design moderno que foca no visual limpo com toques escuros se não houver preferência).

## Proposed Changes

### Dependências
Vamos instalar e configurar as seguintes bibliotecas:
- **Tailwind CSS** (`tailwindcss`, `postcss`, `autoprefixer`): Para estilização utilitária rápida e responsiva.
- **Leaflet** (`leaflet`, `@types/leaflet`): Renderização do mapa. Faremos a integração pura (sem vue-leaflet) no `onMounted` para maior controle de performance.
- **Chart.js** (`chart.js`, `vue-chartjs`): Para renderizar o gráfico comparativo (Bar Chart).
- **Lucide Icons** (`lucide-vue-next`): Para ícones elegantes na UI (Sidebar, KPIs).

---

### Configuração Inicial

#### [NEW] [tailwind.config.js](file:///home/p3dru/pessoal/dashboard_rotas/tailwind.config.js)
Inicializar o Tailwind e configurar a diretiva `content` para ler os arquivos Vue.

#### [NEW] [postcss.config.js](file:///home/p3dru/pessoal/dashboard_rotas/postcss.config.js)
Arquivo gerado para o processamento do Tailwind.

#### [MODIFY] [base.css](file:///home/p3dru/pessoal/dashboard_rotas/src/assets/base.css)
Adicionar as diretivas `@tailwind base; @tailwind components; @tailwind utilities;` e remover estilos padrão indesejados do Vite.

#### [MODIFY] [main.ts](file:///home/p3dru/pessoal/dashboard_rotas/src/main.ts)
Remover o css padrão e importar o novo `base.css`. Limpar importações de router ou pinia que vieram no scaffold padrão.

---

### Componentes de UI

#### [NEW] [MapViewer.vue](file:///home/p3dru/pessoal/dashboard_rotas/src/components/MapViewer.vue)
Componente Leaflet isolado.
- Observa as variáveis `points` e `optimizationResult`.
- Instancia o mapa e define tiles (ex: OpenStreetMap).
- Desenha os marcadores dos pontos de coleta (ícone diferente para o depósito).
- Quando a rota é otimizada, desenha a *Polyline* conectando os pontos na ordem correta.

#### [NEW] [KpiCards.vue](file:///home/p3dru/pessoal/dashboard_rotas/src/components/KpiCards.vue)
Cards reativos e modernos com Tailwind.
- Exibe o status ("Aguardando", "Otimizando...", "Otimizado").
- Exibe a Distância Total (km) e o Tempo Estimado (min).

#### [NEW] [EfficiencyChart.vue](file:///home/p3dru/pessoal/dashboard_rotas/src/components/EfficiencyChart.vue)
Componente empacotando o `vue-chartjs`.
- Renderiza um gráfico de barras comparando a "Distância Sem Otimização" (calculada na ordem sequencial de criação) com a "Distância Otimizada".

#### [MODIFY] [App.vue](file:///home/p3dru/pessoal/dashboard_rotas/src/App.vue)
O Layout principal da aplicação (Grid/Flex).
- **Sidebar**: Controles para "Gerar Pontos" e "Otimizar Rota", com estados de *disabled* e *loading animation*.
- **Main Area**: Dividida entre o `MapViewer` (maior parte da tela), `KpiCards` no topo, e o `EfficiencyChart` abaixo ou em um painel lateral.

## Verification Plan

### Manual Verification
1. Abrir a aplicação em `localhost`.
2. Clicar em "Gerar Pontos" (verificar se o mapa atualiza com 15 marcadores).
3. Clicar em "Otimizar Rota".
4. Observar a UI entrar em estado de Loading (sem travar a tela).
5. Após ~1.5s, verificar se a linha desenhada no mapa conecta os pontos logicamente e se os KPIs e o gráfico são atualizados com os dados reais calculados pelo Web Worker.
