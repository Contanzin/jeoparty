# Jeoparty

Quiz de festa no estilo Jeopardy, para jogar pelo celular ou computador. Uma pessoa cria a sala e apresenta; as outras abrem o link, colocam o nome e jogam. Sem cadastro e sem senha.

- Quadro com temas e valores no aparelho de cada jogador
- Buzina: quem aperta primeiro responde
- Hora da Virada: a aposta surpresa escondida no quadro, sorteada ou na casa que você escolher
- 7 quadros prontos (Ano Novo, famosos do Brasil, jogo de palavras, games e outros), e dá para salvar os seus
- Perguntas com foto, vídeo ou música, e silhueta no estilo "Quem é esse Pokémon?"
- Sons de buzina, certo e errado em todos os aparelhos
- Modo apresentação: uma tela sem as respostas, para compartilhar ou projetar
- Até 3 quadros, pergunta final e tempo para responder, tudo editável
- Individual ou em equipes, e várias salas ao mesmo tempo

## Rodar no seu computador

1. Instale o [Node.js](https://nodejs.org) 22 ou mais novo.
2. Baixe este projeto (botão **Code > Download ZIP**) e extraia.
3. Abra um terminal na pasta e rode:

```
npm install
npm start
```

4. Abra http://localhost:3000 e crie a sala.

## Jogar com quem está no mesmo Wi-Fi

Já funciona. A tela da sala mostra o link certo para mandar aos convidados. Se o Windows perguntar sobre o firewall, permita o acesso. Se o celular não abrir o link, confira se ele não está na rede de convidados do roteador ou nos dados móveis.

## Jogar com quem está em outra casa

### Opção 1: link temporário, sem criar conta

O jogo roda no seu computador e a Cloudflare cria um link público.

1. Instale o [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/).
2. Com o jogo ligado (`npm start`), abra outro terminal e rode:

```
cloudflared tunnel --url http://localhost:3000
```

3. Abra o endereço `https://....trycloudflare.com` que aparecer, crie a sala **por ele** e mande o link.

O link muda a cada vez e para quando você fecha o terminal.

### Opção 2: endereço fixo, grátis, no Render

1. Coloque este projeto no seu GitHub (botão **Fork**).
2. No [Render](https://render.com), escolha **New > Blueprint** e selecione o repositório. O arquivo `render.yaml` já traz a configuração.
3. Quando terminar, o Render mostra o endereço do seu jogo.

No plano grátis, o site dorme depois de 15 minutos sem ninguém e leva cerca de um minuto para acordar. As salas abertas se perdem quando ele dorme ou reinicia. As perguntas que você editou continuam no seu navegador.

### Opção 3: seu próprio servidor

Rode `npm install` e `npm start` em qualquer máquina com Node. A porta vem da variável `PORT` (padrão 3000). Use **um processo só**, porque o jogo fica na memória dele.

Vercel, Netlify, Supabase e Firebase Hosting não servem para este projeto do jeito que ele é: o jogo precisa de um servidor Node ligado o tempo todo.

## Como jogar

1. Crie a sala e mande o link ou o código de 4 letras.
2. Quando todos entrarem, clique em **Sortear quem começa**.
3. A pessoa da vez escolhe uma pergunta. Leia em voz alta e libere a buzina.
4. Quem apertar primeiro responde. Marque certo ou errado: quem acerta ganha o valor e escolhe a próxima; quem erra perde o valor.
5. Na Hora da Virada, só a pessoa da vez responde, e ela aposta antes de ver a pergunta. Para mudar a casa, clique em **Escolher a Hora da Virada** e toque no quadro. Uma partida nova sorteia de novo.

Se cada um estiver em sua casa, façam uma chamada de voz junto.

### Buzina já liberada

Normalmente você lê a pergunta e só então libera a buzina. Marque **Buzina já liberada** no painel para deixar todo mundo buzinar assim que a pergunta abrir. Dá para ligar e desligar no meio da partida. A Hora da Virada não muda, porque só uma pessoa responde.

### Modo apresentação

Clique em **Abrir modo apresentação**. Abre outra aba sem as respostas, boa para compartilhar a tela. Dá para comandar o jogo por ela.

- **Um monitor:** compartilhe essa aba e jogue por ela. As respostas ficam no painel, na outra aba.
- **Dois monitores:** compartilhe só a apresentação, deixe o painel com as respostas no outro e, se quiser, clique em **Esconder botões do jogo**.

Compartilhe a aba ou a janela da apresentação, não a tela inteira, para o painel não aparecer sem querer.

### Sons

O som só toca depois que a pessoa toca na página uma vez; entrar no jogo já conta. Cada aparelho tem o botão **Som ligado**. No iPhone, a chave de silencioso pode calar os sons.

## Escolher ou criar perguntas

Na sala, abra **Escolher presets e editar perguntas**. Em cada quadro, escolha um preset e clique em **Usar neste quadro**. Dá para mudar qualquer pergunta depois. Para guardar um quadro seu e usar de novo, clique em **Salvar como preset**. No fim, clique em **Salvar tudo**.

**Usar neste quadro** e **Salvar tudo** valem na hora, até no meio da partida. O placar fica, e uma casa já usada volta ao jogo se a pergunta dela mudar. Só não dá para trocar com uma pergunta aberta.

### Foto, vídeo e música

Embaixo de cada pergunta, abra **Adicionar foto, vídeo ou música**:

- **Do seu aparelho:** foto (PNG, JPG), vídeo (MP4, WebM) ou áudio (MP3, M4A, OGG, WAV) de até 50 MB. Em vídeo e áudio, dá para escolher em que segundo começa e para.
- **Buscar:** trechos de 30 segundos de músicas e clipes, direto do catálogo da Apple. É grátis e não precisa de conta nem chave. Precisa de internet.
- **Silhueta:** com uma foto de fundo transparente, marque **Mostrar só a silhueta até revelar**. Se a foto tem fundo, remova antes (no Paint do Windows 11: **Remover plano de fundo**) e salve em PNG.

Os arquivos enviados ficam na pasta `midia` do servidor, e os presets guardam só o endereço deles: não apague a pasta se quiser usá-los de novo. No plano grátis do Render, eles somem quando o site dorme ou reinicia.

Os trechos da Apple são prévias para divulgar as músicas. Em uso público ou comercial, confira os termos dela. Use só fotos e vídeos que você pode mostrar.

## Bom saber

- Saiu sem querer? A sala continua. No mesmo navegador, a tela inicial mostra **Voltar para a sua sala**.
- Em outro aparelho, abra **Já apresento uma sala e quero voltar** e digite o código da sala e o **código de apresentador**, que aparece no seu painel. Os dois aparelhos ficam no comando. Não mostre esse código aos jogadores.
- No plano grátis do Render, a sala some se o site dormir (15 minutos sem ninguém com o jogo aberto) ou reiniciar. Nesse caso, nem o código a traz de volta.
- As perguntas editadas ficam salvas no navegador de quem apresenta. Os presets que você cria também. Os que vêm prontos estão em `public/presets.js`.
- Uma sala parada por 24 horas é apagada.
- `npm test` testa as regras do jogo.

## Créditos

- Sons: [Buzz Grid Sounds](https://opengameart.org/content/buzz-grid-sounds), domínio público (CC0).
- Fonte dos títulos: [Big Shoulders](https://github.com/xotypeco/big_shoulders), licença OFL, em `public/titulo-licenca.txt`.
- Fotos dos pratos, do Wikimedia Commons, em tamanho reduzido (`public/prato-1.jpg` a `prato-5.jpg`, nesta ordem). Elas seguem a licença de cada uma, não a MIT:
  - [Sushi](https://commons.wikimedia.org/wiki/File:Sushi_platter.jpg), de chidorian, [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/).
  - [Tacos](https://commons.wikimedia.org/wiki/File:001_Tacos_de_carnitas,_carne_asada_y_al_pastor.jpg), de Larry Miller, [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/).
  - [Paella](https://commons.wikimedia.org/wiki/File:Paella_de_fruit_de_mer.jpg), de Wilfredo Rodríguez, CC0.
  - [Ceviche](https://commons.wikimedia.org/wiki/File:Ceviche_peruano.jpg), de MiguelAlanCS, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
  - [Pad thai](https://commons.wikimedia.org/wiki/File:Phat_Thai_kung_Chang_Khien_street_stall.jpg), de Takeaway, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
