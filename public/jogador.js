import { $, dinheiro, el, enviar, ouvir, pintar, placar, quadro, quemFala, relogio, susto } from './comum.js';
import { mostrarMidia, pausarTudo } from './midia.js';

const tentar = (acao, dados) => {
  $('#falha').textContent = '';
  return enviar('jogador', { acao, ...dados }).catch((e) => { $('#falha').textContent = e.message; });
};

const pergunta = (a) => el('div', { className: 'pergunta' },
  el('p', { className: 'origem', textContent: `${a.final ? 'Pergunta final: ' : ''}${a.categoria}, ${a.especial ? 'aposta de ' : ''}${dinheiro(a.valor)}` }),
  el('p', { className: 'enunciado', textContent: a.pergunta }),
  a.resposta === undefined ? null : el('p', { className: 'resposta', textContent: a.resposta }));

const aposta = (a, minha) => {
  const tema = el('p', { className: 'enunciado', textContent: a.categoria });
  if (!minha) return el('div', { className: 'pergunta' }, el('p', { className: 'origem', textContent: 'Hora da Virada' }), tema);
  const valor = el('input', { id: 'valor', type: 'number', inputMode: 'numeric', min: a.min, max: a.max, step: 1, required: true });
  const form = el('form', { className: 'pergunta' },
    el('p', { className: 'origem', textContent: 'Hora da Virada: o tema é' }), tema,
    el('label', { htmlFor: 'valor', textContent: `Quanto você aposta? De ${dinheiro(a.min)} a ${dinheiro(a.max)}` }), valor,
    el('div', { className: 'acoes' },
      el('button', { type: 'button', textContent: 'Metade', onclick: () => { valor.value = Math.max(a.min, Math.floor(a.max / 2)); } }),
      el('button', { type: 'button', textContent: 'Tudo', onclick: () => { valor.value = a.max; } })),
    el('button', { className: 'principal', textContent: 'Apostar' }));
  form.onsubmit = (ev) => { ev.preventDefault(); tentar('apostar', { valor: valor.valueAsNumber }); };
  return form;
};

const final = (ranking) => {
  const venceram = ranking.filter((x) => x.pontos === ranking[0].pontos).map((x) => x.nome);
  return el('div', { className: 'pergunta' },
    el('p', { className: 'origem', textContent: venceram.length > 1 ? 'Empate na liderança' : 'Quem venceu' }),
    el('p', { className: 'enunciado vencedor', textContent: venceram.join(', ') }),
    el('p', { className: 'resposta', textContent: dinheiro(ranking[0].pontos) }));
};

ouvir((estado) => {
  const { sala, eu } = estado ?? {};
  const jogando = !!(sala && eu);
  $('#fechada').hidden = !!sala;
  $('#entrada').hidden = !sala || jogando;
  $('#controle').hidden = !jogando;
  document.body.classList.toggle('largo', jogando);
  if (!sala) return;

  if (!eu) {
    $('#times').hidden = sala.modo !== 'equipes';
    pintar($('#times'), sala.times.map(({ id, nome }) => ({ id, nome })), (times) => [
      el('legend', { textContent: 'Sua equipe' }),
      ...times.map((t) => el('label', { className: 'opcao' }, el('input', { type: 'radio', name: 'time', value: t.id, required: true }), t.nome)),
    ]);
    return;
  }

  susto(sala);
  relogio(sala.restam);
  const a = sala.atual;
  const minhaVez = sala.vez?.id === eu.id;
  const souEu = a?.quem?.id === eu.id;
  const ranking = placar(sala);

  $('#eu').textContent = quemFala(eu);
  $('#pontos').textContent = dinheiro(eu.pontos);
  pintar($('#palco'),
    sala.fim ? { fim: ranking }
    : !a ? { valores: sala.valores, categorias: sala.categorias, podeEscolher: minhaVez }
    : a.fase === 'aposta' ? { aposta: a, souEu }
    : { pergunta: { ...a, fase: null, quem: null, midia: null } },
    (d) => d.fim ? final(d.fim)
      : d.aposta ? aposta(d.aposta, d.souEu)
      : d.pergunta ? pergunta(d.pergunta)
      : quadro(d, (c, q) => tentar('escolher', { c, q })));

  // Fora do palco: a música não recomeça quando a tela muda de fase.
  pintar($('#midia'), a?.midia ?? null, (m) => [mostrarMidia(m), m && m.tipo !== 'imagem' ? el('p', { className: 'miudo', textContent: 'Aperte para tocar no seu aparelho. Se estão todos juntos, basta o som de quem apresenta.' }) : []].flat());
  if (a?.fase === 'respondendo') pausarTudo();

  const texto =
    sala.fim ? 'Fim de jogo!'
    : !a ? (sala.vez ? `Quadro ${sala.rodada + 1} de ${sala.totalRodadas}. ${minhaVez ? 'É a sua vez: escolha uma pergunta!' : `${quemFala(sala.vez)} escolhe a próxima.`}` : 'O jogo já vai começar. Veja os temas!')
    : a.fase === 'aposta' ? (souEu ? 'Faça sua aposta.' : `${quemFala(a.quem)} está apostando.`)
    : a.fase === 'revelado' ? 'Resposta revelada.'
    : a.fase === 'respondendo' ? (souEu ? 'Sua vez! Responda em voz alta.' : `${quemFala(a.quem)} está respondendo.`)
    : a.especial ? (souEu ? 'Só você responde. Prepare-se!' : `Só ${quemFala(a.quem)} responde esta.`)
    : eu.bloqueado ? 'Você já tentou esta pergunta.'
    : a.fase === 'lendo' ? 'Ouça a pergunta. A buzina já vai abrir.'
    : 'Valendo! Aperte se souber.';
  if ($('#situacao').textContent !== texto) { $('#situacao').textContent = texto; $('#falha').textContent = ''; }
  $('#situacao').classList.toggle('destaque', !sala.fim && (a ? souEu && a.fase !== 'revelado' : minhaVez));

  const b = $('#buzina');
  const botao = a?.fase === 'aberto' && !eu.bloqueado ? 'aberta' : souEu && a.fase === 'respondendo' ? 'minha' : 'espera';
  if (botao === 'minha' && b.dataset.estado !== 'minha') navigator.vibrate?.(200);
  b.dataset.estado = botao;
  b.textContent = { aberta: 'Buzinar', minha: 'Sua vez!', espera: 'Espere' }[botao];
  b.disabled = botao !== 'aberta';
  b.hidden = !a || a.especial || a.fase === 'revelado';

  pintar($('#placar'), ranking.map(({ id, nome, pontos }) => ({ id, nome, pontos, eu: id === eu.id || nome === eu.time })), (r) =>
    r.map((x) => el('li', { className: x.eu ? 'eu' : '' }, el('span', { textContent: x.nome }), el('b', { textContent: dinheiro(x.pontos) }))));
});

const buzinar = async () => {
  const b = $('#buzina');
  if (b.disabled) return;
  b.disabled = true; // o próximo estado do servidor corrige
  await tentar('buzinar');
  if (b.dataset.estado === 'aberta') b.disabled = false;
};
$('#buzina').addEventListener('pointerdown', buzinar); // mais rápido que o clique
$('#buzina').addEventListener('click', buzinar); // teclado e leitor de tela

$('#entrada').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  $('#erro').textContent = '';
  try {
    await enviar('jogador', { acao: 'entrar', nome: f.get('nome'), time: f.get('time') });
  } catch (e) { $('#erro').textContent = e.message; }
});

$('#sair').addEventListener('click', () => {
  if (!confirm('Sair do jogo? No modo individual, seu dinheiro também some.')) return;
  tentar('sair');
});
