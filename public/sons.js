// Sons do jogo: dois arquivos CC0, tocados em velocidades diferentes. [arquivo, velocidade, volume, atraso em segundos]
const SONS = {
  buzina: [['bzzt', 2.4, 1.6, 0]],
  certo: [['ding', 0.75, 1, 0], ['ding', 1, 1, 0.13]],
  errado: [['bzzt', 1.3, 1.6, 0], ['bzzt', 1, 1.8, 0.3]],
};
const ctx = new AudioContext();
const prontos = {};
for (const nome of ['bzzt', 'ding']) {
  fetch(`/${nome}.wav`).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).then((s) => { prontos[nome] = s; }).catch(() => {});
}

let ligado = true;
const botoes = [];
const atualizar = () => botoes.forEach((b) => {
  b.textContent = !ligado ? 'Som desligado' : ctx.state === 'running' ? 'Som ligado' : 'Ativar som';
});
ctx.onstatechange = atualizar;

// O navegador só deixa sair som depois que a pessoa toca na página.
const acordar = () => { if (ctx.state !== 'running') ctx.resume().catch(() => {}); };
for (const ev of ['pointerdown', 'click', 'keydown']) addEventListener(ev, acordar, { capture: true });

export function tocar(nome) {
  if (!ligado || ctx.state !== 'running') return;
  for (const [arquivo, velocidade, volume, atraso] of SONS[nome]) {
    if (!prontos[arquivo]) continue;
    const fonte = new AudioBufferSourceNode(ctx, { buffer: prontos[arquivo], playbackRate: velocidade });
    fonte.connect(new GainNode(ctx, { gain: volume })).connect(ctx.destination);
    fonte.start(ctx.currentTime + atraso);
  }
}
export function ligarSom(sim) { ligado = sim; atualizar(); }
export function botaoSom(b) {
  let parado; // se o som ainda não acordou, o clique só acorda
  b.addEventListener('pointerdown', () => { parado = ctx.state !== 'running'; });
  b.addEventListener('click', () => { if (!ligado) ligarSom(true); else if (!parado) { ligarSom(false); } parado = false; });
  botoes.push(b);
  atualizar();
}
