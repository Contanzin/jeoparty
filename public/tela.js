// Modo apresentação: a tela para mostrar aos outros. O servidor não manda a resposta para cá antes da revelação.
import { $, codigo, ouvir, pintar, placar, quadro, relogio, susto, veredito } from './comum.js';
import { acoesDaPergunta, agir, botao, botaoAvancar, botaoSortear } from './controles.js';
import { mostrarMidia, pausarTudo } from './midia.js';
import { aposta, cartaoPergunta, final, linhaPlacar, situacao } from './palco.js';
import { botaoSom } from './sons.js';

let escondidos = false;
let ultimo = null;

function desenhar(v) {
  ultimo = v;
  $('#fechada').hidden = !!v;
  $('#mostra').hidden = !v;
  if (!v) return;
  const { sala, dono, proximo, links } = v;
  $('#endereco').textContent = new URL(links[0]).host; // em "localhost", o endereço da rede
  const a = sala.atual;
  const manda = dono && !escondidos;
  $('#esconder').hidden = !dono;
  $('#esconder').textContent = escondidos ? 'Mostrar botões do jogo' : 'Esconder botões do jogo';

  susto(sala);
  veredito(sala);
  relogio(sala.restam);
  const texto = situacao(sala, null);
  if ($('#situacao').textContent !== texto) $('#situacao').textContent = texto;

  pintar($('#palco'),
    sala.fim ? { fim: placar(sala) }
    : !a ? { valores: sala.valores, categorias: sala.categorias, rodada: sala.rodada, podeEscolher: manda && !!sala.vez }
    : a.fase === 'aposta' ? { aposta: a }
    : { pergunta: { ...a, fase: null, quem: null, midia: null, tentaram: null } },
    (d) => d.fim ? final(d.fim) : d.aposta ? aposta(d.aposta) : d.pergunta ? cartaoPergunta(d.pergunta) : quadro(d, (c, q) => agir('abrir', { c, q })));
  pintar($('#midia'), a?.midia ?? null, mostrarMidia);
  if (a?.fase === 'respondendo') pausarTudo();

  pintar($('#comandos'), manda ? { a, fim: sala.fim, vez: !!sala.vez, proximo, rodada: sala.rodada, categorias: sala.categorias } : null, (d) =>
    !d ? [] : d.fim ? botao('Voltar ao jogo', () => agir('retomar')) : d.a ? acoesDaPergunta(d.a) : [...(d.vez ? [] : [botaoSortear()]), botaoAvancar(d)]);
  pintar($('#placar'), placar(sala).map(({ id, nome, pontos }) => ({ id, nome, pontos })), (r) => r.map(linhaPlacar));
}

$('#codigo').textContent = codigo;
$('#cheia').addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()));
$('#cheia').hidden = !document.documentElement.requestFullscreen;
$('#esconder').addEventListener('click', () => { escondidos = !escondidos; desenhar(ultimo); });
botaoSom($('#som'));
ouvir(desenhar, '&tela=1');
