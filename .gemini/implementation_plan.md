# Fase 4: KML, Geocoding e Trânsito em Tempo Real

## A Resposta para suas Perguntas
Sim para tudo! A beleza do desenvolvimento Web moderno é que o navegador é um sistema operacional completo. Tudo isso pode ser feito de forma **100% Frontend (sem Nuxt, sem banco de dados próprio)**.

Aqui está como cada ponto será resolvido:

1. **Importar KML (Regiões)**
   - O KML é um arquivo XML do Google Earth. Lemos o arquivo no navegador (usando a API nativa `FileReader`), convertemos para GeoJSON (usando a biblioteca leve `@tmcw/togeojson`) e mandamos o MapLibre desenhar os polígonos coloridos por cima das ruas. Tudo roda instantaneamente na memória do cliente.

2. **Busca de Endereço (Geocoding)**
   - Vamos criar uma barra de pesquisa. Quando você digitar "Avenida Paulista, 1000", faremos uma chamada HTTP para a API gratuita do **Nominatim** (mantida pelo OpenStreetMap). Ela nos devolve a Latitude e Longitude exatas, e nós chamamos a mesma função `addPoint` que o clique no mapa usa.

3. **Trânsito em Tempo Real (Live Traffic)**
   - **É possível sem backend?** Sim. O mapa consome os dados direto do servidor de trânsito.
   - **O Problema:** Diferente da malha viária (OSRM), dados de "trânsito ao vivo" mudam a cada segundo e pertencem a grandes empresas. Não existe uma API pública e gratuita e sem chaves para isso. 
   - **A Solução:** Precisaremos utilizar o provedor de tráfego da **TomTom** ou **Mapbox**. O Frontend vai pedir os blocos de trânsito para a API e pintar as ruas de verde/amarelo/vermelho por baixo da nossa rota.

---

## User Review Required

> [!WARNING]
> **Sobre o Trânsito ao Vivo**: Como explicado, dados em tempo real não são gratuitos de forma open-source. Para habilitarmos a camada de trânsito (linhas vermelhas de engarrafamento nas ruas), precisaremos criar uma chave de API (Token) na **Mapbox** ou **TomTom**. Ambas têm planos gratuitos absurdamente altos (ex: 50.000 requisições/mês grátis), o que é perfeito para nós. 
> **Você concorda em criar uma conta gratuita no Mapbox/TomTom depois e apenas colar a sua chave no código para ativarmos o trânsito?**

## Open Questions

- Na importação do arquivo KML, as regiões/bairros devem ficar permanentemente visíveis, ou você gostaria de um "botão/olhinho" para ligar e desligar a visualização das zonas no mapa?
- Onde você imagina o campo de "Busca de Endereços"? Dentro da Sidebar ou flutuando solto por cima do Mapa?

---

## Proposed Changes

### Dependências
- Instalar a biblioteca de conversão: `npm install @tmcw/togeojson`
- Adicionar tipos: `npm install -D @types/geojson`

### UI / Componentes

#### [MODIFY] [MapViewer.vue](file:///home/p3dru/pessoal/dashboard_rotas/src/components/MapViewer.vue)
- Adição da Source e Layer de `traffic`. Caso seja o Mapbox Traffic, ele fará fetch dos vector tiles e pintará as vias.
- Adição da Source e Layer `kml-regions` do tipo `fill`, para desenhar bairros transparentes baseados num GeoJSON reativo providenciado pelas props.

#### [MODIFY] [App.vue](file:///home/p3dru/pessoal/dashboard_rotas/src/App.vue)
- Criação do `SearchAddress.vue` (novo componente de Autocomplete).
- Criação de um `<input type="file" accept=".kml">` estilizado na Sidebar para importar os polígonos.

#### [NEW] [src/composables/useGeocoding.ts](file:///path/to/be/created)
- Novo composable para lidar com os fetches ao `https://nominatim.openstreetmap.org/search`, com *debounce* (para não sobrecarregar a API enquanto digita) e tratamento de erros.

#### [NEW] [src/composables/useKML.ts](file:///path/to/be/created)
- Novo composable para cuidar do `FileReader` e parser de XML via `DOMParser`, abstraindo a lógica bruta de arquivo pra fora dos componentes visuais.
