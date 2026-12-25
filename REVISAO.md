# Revisão de habblet-scripts

Revisão sobre o commit [`06fb74cd8bed1db50e47fba624aa419e5271974b`](https://github.com/xitinhodev/habblet-scripts/commit/06fb74cd8bed1db50e47fba624aa419e5271974b), incorporada ao repositório [`habblet-scripts`](https://github.com/xitinhodev/habblet-scripts).
Distribuições geradas: Mimic **15.1.3**, Room Cloner **11.2.3** e Injetor de Fotos **1.0.3**.

Esta versão inclui a assinatura de ajuda COBRA somente nos comentários do código,
com desenho em ASCII e crédito à revisão assistida por ChatGPT. A autoria original
de xitinhodev permanece nos metadados e no comentário. Os painéis do jogo não exibem
essa assinatura.

A revisão concentrou-se em protocolo binário, ciclo de vida dos sockets, importação de dados e distribuição dos scripts. Os problemas abaixo foram corrigidos nesta versão.

| Prioridade | Problema observado no código original | Correção e evidência |
| --- | --- | --- |
| Alta | `importJson()` e `reset()` trocavam o objeto `cfg`, mas os controles da interface continuavam escrevendo na referência antiga. | Mantida a identidade do objeto; importação e reset atualizam tarefas, alvos e headers em execução. Testes `config.test.mjs` e `ui-config.test.mjs`. |
| Alta | Um save com debounce podia gravar os alvos antigos depois de importar uma configuração nova. Arrays e objetos dos defaults também eram compartilhados entre instâncias. | Cancelamento do save pendente, descarte da referência anterior e cópias independentes de coleções. Testes de persistência e isolamento. |
| Alta | Mensagens `ArrayBuffer` podiam ultrapassar um `Blob` ainda em conversão. Um `Blob` antigo podia reativar um socket já fechado. O cloner ignorava `Blob`. | Fila ordenada compartilhada pelos três scripts, com encerramento no evento `close`. Testes de fragmentação mista, offset de `DataView` e reconexão nas distribuições executadas em VM. |
| Alta | Uma exceção no observador de saída impedia o envio nativo do jogo; uma exceção no consumidor de entrada podia interromper os pacotes seguintes. | Isolamento dos observadores e avanço do stream antes da entrega ao consumidor. O envio manual preserva erros reais do WebSocket; helpers de envio retornam `false` em falhas. |
| Alta | O disparador permanecia ativo após desconectar e mantinha trabalho da sessão anterior. | Desconexão cancela disparador, fila de mensagens, ecos e estado do quarto. Reproduzido e validado no teste do bundle final. |
| Alta | Strings UTF-8 acima de 65.535 bytes tinham o tamanho truncado no campo de 16 bits, produzindo pacotes inconsistentes. | Writers rejeitam a string antes de alterar o pacote. Cobertura de emojis, tamanho máximo e writers dos três scripts. |
| Média | JSON com tipos inesperados podia causar erros em filtros, textos e alvos. Importação de quarto substituía o estado antes de verificar listas e coordenadas. | Validação de configuração e de quarto; análise do candidato antes de substituir o quarto atual. Alturas negativas, Wireds e metadados compatíveis são preservados. |
| Média | Remover overrides mantinha os headers antigos em execução; overrides podiam contaminar o cache de detecção. Valores fora do intervalo de `int16` eram aceitos. | Separação entre headers detectados e overrides, restauração ao remover/resetar e validação numérica. Nenhum novo ID de protocolo foi inferido. |
| Média | A câmera podia descartar o restante de um frame contendo vários pacotes ou impedir o envio quando o canvas falhava. | Substituição apenas de um pacote completo isolado; preservação do frame original em mensagens compostas e em erros de edição. |
| Média | O Mimic usava `@match *://*/*`, executando fora do Habblet. | Escopo limitado aos domínios Habblet explicitamente declarados. |
| Desempenho | O cloner realocava e copiava todo o pacote acumulado a cada novo fragmento. | Buffer reutilizável com crescimento geométrico, compactação e limite de 32 MiB para o buffer RX; limite individual de pacote mantido em 15 MiB. |
| Manutenção | Câmera e cloner tinham implementações de stream independentes. Os testes reconstruíam arquivos enquanto outros testes os liam, e deixavam timers abertos. | Build compartilhado e validado antes da gravação, testes sem gravações concorrentes, cleanup de timers e workflow de CI. |

## Validação executada

- Ambiente local: Node **v24.24.0**.
- Original: `npm run check` passou com **21 testes**.
- Antes das correções, **14 dos novos casos de regressão** falharam; outro caso reproduziu o disparador ativo após desconexão.
- Versão final: `npm run check` passou com **53 testes**, sem falhas, skips ou testes cancelados. O comando gera os três scripts, confere sua sintaxe e executa a suíte.
- Os testes executam os scripts finais em sandbox JavaScript e verificam envios e recebimentos com WebSocket simulado.
- `git diff --check` passou.
- O workflow executa a mesma verificação em Node 20 e 24. Os resultados de CI estão disponíveis na aba Actions do repositório. O teste local foi feito em Node 24.

O log local é gerado em `validation.log` e não é versionado. Para repetir:

```bash
npm run check > validation.log 2>&1
```

## Medição de desempenho

`npm run benchmark` compara a remontagem original do cloner com o buffer novo, sem rede e sem os parsers do jogo. Cada resultado é a mediana de três execuções. As duas variantes fazem uma cópia independente do corpo, como exige o parser atual do cloner.

| Cenário sintético | Original | Revisado | Bytes copiados: original → revisado |
| --- | --- | --- | --- |
| Um pacote completo de 64 KiB | 0,0044 ms | 0,0134 ms | 65.530 → 131.066 |
| Um pacote de 2 MiB em fragmentos de 4 KiB | 19,7511 ms | 0,4101 ms | 540.012.538 → 6.225.914 |

No cenário fragmentado desta execução, a remontagem levou aproximadamente **48,2 vezes menos tempo**, com **86,7 vezes menos bytes copiados**. No pacote pequeno completo há um custo adicional de aproximadamente 0,009 ms. Os números variam por máquina e execução; não medem FPS, tempo de construção de quartos ou desempenho global do Habblet. Não demonstram uma melhoria de 100 vezes no produto inteiro.

Os resultados brutos locais são gerados em `benchmark-results.json` e não são versionados. Para repetir:

```bash
node scripts/benchmark-stream.mjs > benchmark-results.json
```

## Instalação e limites da entrega

O código e os scripts prontos estão nesta pasta. Para instalar, substitua o conteúdo do script correspondente no editor do Tampermonkey e salve. Exporte sua configuração e seu quarto antes de experimentar a revisão. Os nomes dos scripts e as chaves de armazenamento foram preservados para permitir a atualização da instalação existente.

Os arquivos de distribuição usam os links de instalação e atualização deste repositório.
O repositório original e seus créditos foram preservados.

**Não testado dentro do Habblet.** Compatibilidade com a build atual do hotel, detecção de headers, importação pelo Tampermonkey, permissões de quarto e confirmações reais de compra, colocação e Wireds precisam de validação no jogo. Os testes não efetuam compras nem ações no servidor.

Importar ou resetar a configuração agora interrompe as tarefas anteriores e aplica os alvos da nova configuração. Quartos com listas inválidas ou coordenadas armazenadas como texto são rejeitados em vez de entrar parcialmente no estado da aplicação. Dados antigos fora desse formato precisam ser corrigidos antes de importar.

Os blocos `BEGIN SHARED RUNTIME` são gerados por `scripts/build.mjs`; edite as fontes em `src/` e rode `npm run build`. A separação completa das demais rotinas do cloner e da câmera em módulos continua fora desta revisão.
