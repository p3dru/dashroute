# 🗺️ Atlas Basis

![Atlas Basis Logo](public/favicon.png)

**Atlas Basis** é uma plataforma moderna e expansível focada na **Otimização Tática de Rotas**. Com uma arquitetura genérica, o sistema serve como fundação (basis) para a construção de soluções logísticas variadas, seja para frotas de entrega, rotas de coleta de lixo, ou equipes de serviço de campo.

O aplicativo utiliza renderização de **Mapas 3D**, integração com servidores de roteamento (OSRM) e processamento paralelo para resolver problemas complexos como o VRP (Vehicle Routing Problem) e o TSP (Traveling Salesperson Problem).

---

## ✨ Principais Funcionalidades

- **Visualização 3D Imersiva:** Renderização de malha viária, construções e câmeras tridimensionais, alimentada por [MapLibre GL JS](https://maplibre.org/).
- **Algoritmos de Otimização (Web Workers):** Implementação local de algoritmos como _Nearest Neighbor_, _2-Opt_, _Algoritmo Genético_ e _Ant Colony Optimization_, rodando em threads paralelas (Web Workers) para não travar a interface.
- **Clustering de Frotas (K-Means):** Suporte nativo para múltiplos veículos, agrupando de forma inteligente os pontos de coleta geograficamente para dividir as rotas.
- **Lógica de Round-Trip:** Todo veículo recebe instruções de rota de ciclo fechado, sendo forçado a sair do depósito (Ponto A) e retornar para o mesmo local após a última entrega.
- **Direções Passo a Passo (Turn-by-Turn):** Painel interativo com a lista completa de manobras de navegação, ruas e distâncias extraídas do roteador.
- **Integração OSRM:** Cálculos de matriz de distâncias viárias e roteamento (snap to road) utilizando APIs do Open Source Routing Machine.
- **HUD Ergonômico (Slate Dark Mode):** Interface limpa, contrastante e com navegação estruturada através de painéis sobrepostos (modals e tooltips).
- **Benchmarking em Tempo Real:** Sistema de comparação que permite visualizar a eficiência (economia de Km) após a otimização das rotas.

---

## 🛠️ Tecnologias Utilizadas

- **Core:** [Vue 3](https://vuejs.org/) (Composition API, Script Setup), [Vite](https://vitejs.dev/), [TypeScript](https://www.typescriptlang.org/)
- **Estilização:** [Tailwind CSS](https://tailwindcss.com/) (Sistema de cores Slate/Acid Green)
- **Mapas e Geo:** [MapLibre GL JS](https://maplibre.org/)
- **Gráficos e KPIs:** [Chart.js](https://www.chartjs.org/) (via `vue-chartjs`)
- **Ícones:** [Lucide Vue](https://lucide.dev/)

---

## 🚀 Como Rodar o Projeto Localmente

### 1. Pré-requisitos
- [Node.js](https://nodejs.org/) (versão 18+ recomendada)
- NPM ou Yarn

### 2. Instalação

Clone o repositório e instale as dependências:

```bash
# Instalar dependências
npm install
```

### 3. Rodando o Servidor de Desenvolvimento

Para rodar a aplicação localmente e visualizar suas modificações em tempo real (HMR):

```bash
npm run dev
```

A aplicação estará disponível em `http://localhost:5173`.

### 4. Build de Produção

Para gerar o bundle minificado para deploy:

```bash
npm run build
```

---

## 📂 Estrutura Principal de Diretórios

```text
├── public/                # Arquivos estáticos e favicon (favicon.png)
├── src/
│   ├── assets/            # CSS globais (Tailwind base)
│   ├── components/        # Componentes Vue independentes (MapViewer, KpiCards, etc.)
│   ├── composables/       # Funções utilitárias globais (useGeocoding, useTheme)
│   ├── workers/           # Lógica pesada e TSP Solvers (tspWorker.ts)
│   ├── types/             # Tipagens TypeScript para rotas, passos e pontos
│   ├── App.vue            # Componente Raiz e orquestrador de estado do HUD
│   └── main.ts            # Ponto de entrada do Vue
├── index.html             # Arquivo mestre HTML
├── package.json           # Dependências e scripts
├── tailwind.config.js     # Configuração do Tailwind CSS
└── tsconfig.json          # Configurações do compilador TypeScript
```

---

## 🧠 Arquitetura de Otimização (Under the hood)

O coração do Atlas Basis está no seu `tspWorker.ts`. Quando o usuário possui múltiplos pontos no mapa e aciona a otimização:

1. **Montagem da Matriz:** O sistema faz uma requisição para a API OSRM `table/v1` com `radiuses=unlimited` para descobrir a distância real da malha viária entre todos os pontos. Caso a requisição falhe, utiliza cálculos matemáticos (Haversine) como *fallback*.
2. **K-Means Clustering:** Se a frota possuir mais de 1 veículo, os pontos são clusterizados geograficamente, designando uma "bolha" para cada motorista.
3. **Solver Tático:** Cada cluster passa pelo algoritmo de TSP selecionado (Nearest Neighbor, Genetic, etc.). 
4. **Fechamento (Round-Trip):** A matriz de roteamento obriga o final de cada caminho a voltar para o índice `0` (Depósito inicial).
5. **Roteamento Visual:** Os novos arrays ordenados são enviados ao `MapViewer`, que bate na API OSRM `route/v1` para baixar o vetor `geometry=full`, desenhando as ruas perfeitamente no mapa 3D.

---
_Desenvolvido para expandir o entendimento sobre como mapas 3d e simulações se comportam_
