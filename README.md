# habblet-scripts

Scripts de Tampermonkey para Habblet criados por
[`xitinhodev`](https://github.com/xitinhodev/habblet-scripts).
Esta revisão preserva o histórico e a licença MIT do projeto.

## Como usar

Com o Tampermonkey ou Violentmonkey instalado, é só abrir o link raw do script que você quer instalar:

- [`tampermonkey.user.js`](https://raw.githubusercontent.com/xitinhodev/habblet-scripts/main/tampermonkey.user.js) — mimic (fala e visual), auto-reply, disparador e entra/sai
- [`room-cloner.user.js`](https://raw.githubusercontent.com/xitinhodev/habblet-scripts/main/room-cloner.user.js) — copiar quarto inteiro (chão, parede, altura negativa, pintura) e gerar pixel art / estátua 3D
- [`camera-imager.user.js`](https://raw.githubusercontent.com/xitinhodev/habblet-scripts/main/camera-imager.user.js) — injetor de fotos na câmera (enviar imagem do PC/URL, pixel art, texto e thumbnail do quarto no atalho `F6`)

## `tampermonkey.user.js`

O código dele fica separado na pasta [`src/`](src/) e é juntado no arquivo final pelo `npm run build`.

- Trava alvo por clique, fala, radar ou nick, e copia visual na hora quando troca de roupa
- Tem estilos de texto, anti-reverso, auto-caça de alt/fake e auto-reply por palavra-chave
- Disparador em normal/grito/sussurro com packs salvos e entra/sai anti-kick
- Controle de flood pra não tomar mute e filtro de comandos/links
- Aba de logs e config pra mexer nos headers do Nitro ou importar/exportar JSON sem F5

Atalhos: `F2` abre/fecha, `F4` pausa mimic, `F8` liga disparador, `F9` liga entra/sai, `Esc` cancela seleção, `Shift+Esc` para tudo, `Alt+Shift+M` força abrir o painel.

## `room-cloner.user.js`

- Salva o quarto no IndexedDB (não perde se der F5) e permite exportar/importar JSON
- Cola um quarto pequeno dentro de um maior usando o seletor de área
- Copia e restaura configurações de Wireds automaticamente (com remapeamento de IDs)
- Aba **Ferramentas**: recolhedor rápido (tudo, chão, parede ou filtro) e construtor em lote (mover X/Y e girar +90°)
- Aba **Pacotes**: inspetor WebSocket ao vivo (RX/TX) com filtro por header/ID
- Confere o inventário antes e compra o que falta no catálogo em paralelo
- Monta pixel art e estátua 3D usando os blocos só-moedas

## Build e testes

Se quiser editar a pasta `src/` (precisa do Node 20+):

```bash
npm run build
npm test
npm run check
```

## Revisão de confiabilidade

Esta cópia inclui Mimic **15.1.3**, Room Cloner **11.2.3** e Injetor de Fotos **1.0.3**.
As mudanças estão descritas em [`REVISAO.md`](REVISAO.md), com os problemas encontrados,
as correções, os testes executados e as limitações da validação.

`npm run build` agora valida e atualiza os três scripts. Os trechos marcados como
`BEGIN SHARED RUNTIME` são gerados: edite os módulos em `src/protocol/` e `src/room-data.js`,
depois execute o build. O restante do cloner e da câmera continua no respectivo `.user.js`.
`npm run benchmark` executa a comparação sintética do buffer descrita na revisão.

Para instalar, abra um dos links acima com o Tampermonkey instalado. Também é possível
editar o script no Tampermonkey e substituir o conteúdo pelo arquivo `.user.js`
correspondente. Faça uma exportação da configuração e do quarto antes de testar.
Os links de instalação e atualização desta revisão apontam para este repositório.

Para enviar o projeto completo a alguém, compartilhe o link deste repositório ou use
**Code → Download ZIP**. A revisão foi validada com 53 testes automatizados;
o funcionamento dentro da build atual do Habblet ainda precisa de teste no jogo.

Os três scripts incluem uma cobra em ASCII apenas nos comentários no início do código.
O desenho e os créditos de ajuda vêm de `src/signature.txt`; nenhuma assinatura é exibida
nos painéis do jogo. Os créditos originais de xitinhodev foram mantidos.
