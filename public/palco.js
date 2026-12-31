// O que jogador e tela de apresentação mostram do mesmo jeito.
import { dinheiro, el, quemFala } from './comum.js';

export const cartaoPergunta = (a) => el('div', { className: `pergunta${a.resposta === undefined ? ' abre' : ''}` },
  el('p', { className: 'origem', textContent: `${a.final ? 'Pergunta final: ' : ''}${a.categoria}, ${a.especial ? 'aposta de ' : ''}${dinheiro(a.valor)}` }),
  el('p', { className: 'enunciado', textContent: a.pergunta }),
  a.resposta === undefined ? null : el('p', { className: 'resposta', textContent: a.resposta }));

export const aposta = (a) => el('div', { className: 'pergunta' },
  el('p', { className: 'origem', textContent: 'Hora da Virada' }), el('p', { className: 'enunciado', textContent: a.categoria }));

export const final = (ranking) => {
  if (!ranking.length) return el('p', { textContent: 'Ninguém jogou.' });
  const venceram = ranking.filter((x) => x.pontos === ranking[0].pontos).map((x) => x.nome);
  return el('div', { className: 'pergunta' },
    el('p', { className: 'origem', textContent: venceram.length > 1 ? 'Empate na liderança' : 'Quem venceu' }),
    el('p', { className: 'enunciado vencedor', textContent: venceram.join(', ') }),
    el('p', { className: 'resposta', textContent: dinheiro(ranking[0].pontos) }));
};

export const linhaPlacar = (x) =>
  el('li', { className: x.eu ? 'eu' : '' }, el('span', { textContent: x.nome }), el('b', { textContent: dinheiro(x.pontos) }));

// `eu` é nulo na tela de apresentação.
export function situacao(sala, eu) {
  const a = sala.atual;
  const minhaVez = !!eu && sala.vez?.id === eu.id;
  const souEu = !!eu && a?.quem?.id === eu.id;
  return sala.fim ? 'Fim de jogo!'
    : !a ? (sala.vez ? `Quadro ${sala.rodada + 1} de ${sala.totalRodadas}. ${minhaVez ? 'É a sua vez: escolha uma pergunta!' : `${quemFala(sala.vez)} escolhe a próxima.`}` : 'O jogo já vai começar. Veja os temas!')
    : a.fase === 'aposta' ? (souEu ? 'Faça sua aposta.' : `${quemFala(a.quem)} está apostando.`)
    : a.fase === 'revelado' ? 'Resposta revelada.'
    : a.fase === 'respondendo' ? (souEu ? 'Sua vez! Responda em voz alta.' : `${quemFala(a.quem)} está respondendo.`)
    : a.especial ? (souEu ? 'Só você responde. Prepare-se!' : `Só ${quemFala(a.quem)} responde esta.`)
    : eu?.bloqueado ? 'Você já tentou esta pergunta.'
    : a.fase === 'lendo' ? 'Ouça a pergunta. A buzina já vai abrir.'
    : 'Valendo! Aperte se souber.';
}
