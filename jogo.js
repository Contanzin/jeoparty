// Regras do jogo. Sem rede e sem disco: só altera o objeto `sala`.
import { randomInt, randomUUID } from 'node:crypto';

const MAX_JOGADORES = 100;
export const APOSTA_MINIMA = 5; // como no Jeopardy original

export class ErroJogo extends Error {}
const exige = (ok, msg) => { if (!ok) throw new ErroJogo(msg); };

// A sala guarda a própria cópia das perguntas; `trocarConfig` é quem a atualiza.
export const novaSala = (modo, nomesTimes, config) => ({
  modo, // 'individual' | 'equipes'
  config: structuredClone(config),
  times: modo === 'equipes' ? nomesTimes.map((nome, i) => ({ id: `t${i + 1}`, nome, pontos: 0 })) : [],
  jogadores: [],
  rodada: 0,
  especiais: config.quadros.map(sortearEspeciais), // por quadro: ["categoria-linha"]
  usadas: [], // do quadro atual: "categoria-linha"
  vez: null, // id de quem escolhe a próxima pergunta
  atual: null, // { c, q, final, especial, fase: aposta|lendo|aberto|respondendo|revelado, valor, quem, bloqueados, prazo }
  finalFeita: false,
  buzinaLivre: false, // true: dá para buzinar assim que a pergunta abre, sem esperar a leitura
  veredito: null, // último julgamento: { id, certo, valor, nome, time }, para as telas tocarem o som
  fim: false,
});

// Uma aposta surpresa por categoria, em casas que tenham pergunta.
function sortearEspeciais(quadro) {
  const cats = quadro.categorias
    .map((cat, c) => cat.perguntas.flatMap((p, q) => (p.pergunta ? [`${c}-${q}`] : [])))
    .filter((casas) => casas.length);
  const sorteadas = [];
  while (sorteadas.length < quadro.especiais && cats.length) {
    const [casas] = cats.splice(randomInt(cats.length), 1);
    sorteadas.push(casas[randomInt(casas.length)]);
  }
  return sorteadas;
}

// Vale na hora, até no meio da partida: placar e vez ficam, e a casa já usada que ganhou outra pergunta volta ao jogo.
// As Horas da Virada ficam onde estão, a não ser que a quantidade mude ou a casa fique sem pergunta.
export function trocarConfig(sala, config) {
  exige(!sala.atual, 'Feche a pergunta aberta antes de trocar.');
  exige(config.quadros.length > sala.rodada, 'Não dá para remover o quadro que está em jogo.');
  const antes = sala.config.quadros;
  const casa = (quadro, id) => { const [c, q] = id.split('-'); return quadro.categorias[c]?.perguntas[q]; };
  const igual = (id) => JSON.stringify(casa(antes[sala.rodada], id)) === JSON.stringify(casa(config.quadros[sala.rodada], id));
  sala.usadas = sala.usadas.filter(igual);
  sala.especiais = config.quadros.map((quadro, i) =>
    antes[i]?.especiais === quadro.especiais && sala.especiais[i].every((id) => casa(quadro, id)?.pergunta) ? sala.especiais[i] : sortearEspeciais(quadro));
  sala.config = structuredClone(config);
}

// Quem apresenta põe ou tira a Hora da Virada de uma casa do quadro atual.
export function marcarVirada(sala, c, q) {
  exige(!sala.fim && !sala.atual, 'Feche a pergunta aberta antes de mudar a Hora da Virada.');
  const casa = `${c}-${q}`;
  exige(sala.config.quadros[sala.rodada].categorias[c]?.perguntas[q]?.pergunta, 'Essa casa está vazia.');
  exige(!sala.usadas.includes(casa), 'Essa pergunta já foi usada.');
  const marcadas = sala.especiais[sala.rodada];
  sala.especiais[sala.rodada] = marcadas.includes(casa) ? marcadas.filter((x) => x !== casa) : [...marcadas, casa];
}

// Outra partida na mesma sala: ficam as pessoas e as equipes, o placar zera.
export function reiniciar(sala, config) {
  const nova = novaSala(sala.modo, sala.times.map((t) => t.nome), config);
  nova.buzinaLivre = !!sala.buzinaLivre;
  nova.jogadores = sala.jogadores.map((j) => ({ ...j, pontos: 0 }));
  return nova;
}

const achar = (sala, id) => sala.jogadores.find((j) => j.id === id);
// Quem ganha ou perde dinheiro: a equipe ou a própria pessoa.
const dono = (sala, jogador) =>
  sala.modo === 'equipes' ? sala.times.find((t) => t.id === jogador.time) : jogador;

export function entrar(sala, nome, time, token) {
  exige(sala && !sala.fim, 'Não há jogo aberto agora.');
  exige(sala.jogadores.length < MAX_JOGADORES, 'A sala está cheia.');
  exige(!sala.jogadores.some((j) => j.nome.toLowerCase() === nome.toLowerCase()), 'Já tem alguém com esse nome. Tente outro.');
  if (sala.modo === 'equipes') exige(sala.times.some((t) => t.id === time), 'Escolha uma equipe.');
  const jogador = { id: randomUUID(), token, nome, time: sala.modo === 'equipes' ? time : null, pontos: 0 };
  sala.jogadores.push(jogador);
  return jogador;
}

export function sortearVez(sala) {
  exige(sala.jogadores.length, 'Ninguém entrou na sala ainda.');
  sala.vez = sala.jogadores[randomInt(sala.jogadores.length)].id;
}

export function darVez(sala, id) {
  exige(achar(sala, id), 'Essa pessoa não está na sala.');
  exige(sala.atual?.fase !== 'aposta', 'Espere a aposta terminar.');
  sala.vez = id;
}

export function remover(sala, id) {
  sala.jogadores = sala.jogadores.filter((j) => j.id !== id);
  const a = sala.atual;
  if (a?.quem === id && a.fase !== 'revelado') {
    if (a.especial) sala.atual = null; // a casa volta para o quadro
    else Object.assign(a, { quem: null, fase: 'aberto', prazo: null });
  }
  if (sala.vez === id) {
    sala.vez = null;
    if (sala.jogadores.length) sortearVez(sala);
  }
}

const faseInicial = (sala) => (sala.buzinaLivre ? 'aberto' : 'lendo');

// Ligar no meio da leitura já abre a buzina. Na Hora da Virada nada muda: só uma pessoa responde.
export function definirBuzina(sala, livre) {
  sala.buzinaLivre = livre;
  if (livre && sala.atual?.fase === 'lendo' && !sala.atual.especial) sala.atual.fase = 'aberto';
}

// `jogador` é quem clicou; sem ele, foi o adm escolhendo por quem está na vez.
export function abrir(sala, c, q, jogador) {
  exige(!sala.fim && !sala.atual, 'Já existe uma pergunta aberta.');
  exige(sala.vez, 'Primeiro defina quem escolhe.');
  exige(!jogador || jogador.id === sala.vez, 'Não é a sua vez de escolher.');
  const quadro = sala.config.quadros[sala.rodada];
  const casa = `${c}-${q}`;
  exige(quadro.categorias[c]?.perguntas[q]?.pergunta, 'Essa casa está vazia.');
  exige(!sala.usadas.includes(casa), 'Essa pergunta já foi usada.');
  const especial = sala.especiais[sala.rodada].includes(casa);
  sala.atual = {
    c, q, final: false, especial,
    fase: especial ? 'aposta' : faseInicial(sala),
    valor: especial ? null : quadro.valores[q],
    quem: especial ? sala.vez : null,
    bloqueados: [], prazo: null,
  };
}

// Regra do Jeopardy: aposta até tudo o que tem, ou até o maior valor do quadro se tiver menos que isso.
const apostaMaxima = (sala) =>
  Math.max(dono(sala, achar(sala, sala.atual.quem)).pontos, ...sala.config.quadros[sala.rodada].valores, APOSTA_MINIMA);

export function apostar(sala, valor, jogador) {
  const a = sala?.atual;
  exige(a?.fase === 'aposta', 'Não há aposta aberta.');
  exige(!jogador || jogador.id === a.quem, 'Só quem está na vez pode apostar.');
  const max = apostaMaxima(sala);
  exige(valor >= APOSTA_MINIMA && valor <= max, `A aposta vai de ${APOSTA_MINIMA} a ${max}.`);
  Object.assign(a, { valor, fase: 'lendo' });
}

const iniciarResposta = (sala, quem) =>
  Object.assign(sala.atual, { fase: 'respondendo', quem, prazo: Date.now() + sala.config.tempo * 1000 });

// Fim da leitura: abre a buzina ou, na aposta, já conta o tempo de quem apostou.
export function liberar(sala) {
  const a = sala.atual;
  exige(a?.fase === 'lendo', 'A pergunta não está em leitura.');
  if (a.especial) iniciarResposta(sala, a.quem);
  else a.fase = 'aberto';
}

// O Node atende um pedido por vez, então o primeiro que chega ganha, sem empate.
// ponytail: vale a ordem de chegada no servidor; não compensa a latência da internet de cada um.
export function buzinar(sala, jogador) {
  exige(sala?.atual?.fase === 'aberto', 'A buzina está fechada.');
  exige(!sala.atual.bloqueados.includes(dono(sala, jogador).id), 'Você já tentou esta pergunta.');
  iniciarResposta(sala, jogador.id);
}

// `id` confirma quem está sendo julgado: um clique duplo não pode punir a próxima pessoa.
export function julgar(sala, id, certo) {
  const a = sala.atual;
  exige(a?.fase === 'respondendo' && a.quem === id, 'Essa resposta já foi julgada.');
  const jogador = achar(sala, id);
  const alvo = dono(sala, jogador);
  sala.veredito = { id: randomUUID(), certo, valor: a.valor, nome: jogador.nome, time: sala.times.find((t) => t.id === jogador.time)?.nome ?? null };
  alvo.pontos += certo ? a.valor : -a.valor;
  a.prazo = null;
  if (certo) {
    sala.vez = id;
    a.fase = 'revelado';
  } else if (a.especial) a.fase = 'revelado';
  else {
    a.bloqueados.push(alvo.id);
    Object.assign(a, { fase: 'aberto', quem: null });
  }
}

export function revelar(sala) {
  exige(sala.atual?.fase === 'aberto', 'Não dá para revelar agora.');
  sala.atual.fase = 'revelado';
}

export function fechar(sala) {
  const a = sala.atual;
  exige(a?.fase === 'revelado', 'Revele a resposta antes de fechar.');
  if (a.final) sala.finalFeita = sala.fim = true;
  else sala.usadas.push(`${a.c}-${a.q}`);
  sala.atual = null;
}

export function cancelar(sala) {
  const a = sala.atual;
  const intocada = a?.fase === 'aberto' && !a.final && !a.bloqueados.length;
  exige(['aposta', 'lendo'].includes(a?.fase) || intocada, 'Não dá para voltar agora.');
  sala.atual = null;
}

export const proximo = (sala) => {
  const { quadros, final } = sala.config;
  if (sala.rodada + 1 < quadros.length) return 'quadro';
  return final.ativa && final.pergunta && !sala.finalFeita ? 'final' : 'fim';
};

// `esperado` é o que o botão dizia: clique duplo não pula um quadro inteiro.
export function avancar(sala, esperado, rodada) {
  exige(!sala.atual && !sala.fim, 'Feche a pergunta atual primeiro.');
  exige(proximo(sala) === esperado && sala.rodada === rodada, 'O jogo já avançou.');
  if (esperado === 'quadro') { sala.rodada++; sala.usadas = []; }
  else if (esperado === 'final') {
    sala.atual = { final: true, especial: false, fase: faseInicial(sala), valor: sala.config.final.valor, quem: null, bloqueados: [], prazo: null };
  } else sala.fim = true;
}

export function ajustar(sala, id, delta) {
  const alvo = (sala.modo === 'equipes' ? sala.times : sala.jogadores).find((x) => x.id === id);
  exige(alvo, 'Não encontrei esse nome no placar.');
  alvo.pontos += delta;
}

// Antes de revelar, o convidado recebe só a silhueta; o endereço da foto original não sai daqui.
const midiaVisivel = (m, tudo) =>
  tudo || !m.sombra ? m : { tipo: m.tipo, src: m.sombra, escondida: true };

// O que cada tela pode ver. Tokens nunca saem daqui. Respostas e casas de aposta só vão para o adm.
export function visao(sala, config, { adm = false, token = null } = {}) {
  const v = { adm, sala: null, eu: null, ...(adm && { config }) };
  if (!sala) return v;
  const a = sala.atual;
  const quadro = sala.config.quadros[sala.rodada];
  const pessoa = (id) => {
    const j = achar(sala, id);
    return j ? { id: j.id, nome: j.nome, time: sala.times.find((t) => t.id === j.time)?.nome ?? null } : null;
  };
  const casa = a && (a.final ? sala.config.final : quadro.categorias[a.c].perguntas[a.q]);
  v.sala = {
    modo: sala.modo,
    fim: sala.fim,
    times: sala.times,
    jogadores: sala.jogadores.map(({ id, nome, time, pontos }) => ({ id, nome, time, pontos })),
    rodada: sala.rodada,
    buzinaLivre: !!sala.buzinaLivre,
    veredito: sala.veredito ?? null,
    totalRodadas: sala.config.quadros.length,
    vez: pessoa(sala.vez),
    valores: quadro.valores,
    categorias: quadro.categorias.map((cat, c) => ({
      nome: cat.nome,
      casas: cat.perguntas.map((p, q) => (!p.pergunta ? 'vazia' : sala.usadas.includes(`${c}-${q}`) ? 'usada' : 'livre')),
    })),
    restam: a?.prazo ? Math.max(0, a.prazo - Date.now()) : null,
    atual: a && {
      fase: a.fase,
      final: a.final,
      especial: a.especial,
      tentaram: a.bloqueados.length > 0,
      categoria: a.final ? casa.categoria : quadro.categorias[a.c].nome,
      valor: a.valor,
      quem: pessoa(a.quem),
      ...(a.fase === 'aposta' && { min: APOSTA_MINIMA, max: apostaMaxima(sala) }),
      ...((adm || a.fase !== 'aposta') && { pergunta: casa.pergunta }), // aposta às cegas, só pelo tema
      ...((adm || a.fase === 'revelado') && { resposta: casa.resposta }),
      ...(casa.midia && (adm || a.fase !== 'aposta') && { midia: midiaVisivel(casa.midia, adm || a.fase === 'revelado') }),
    },
    ...(adm && { especiais: sala.especiais[sala.rodada], proximo: proximo(sala) }),
  };
  const eu = token && sala.jogadores.find((j) => j.token === token);
  if (eu) {
    const d = dono(sala, eu);
    v.eu = { ...pessoa(eu.id), pontos: d.pontos, bloqueado: !!a?.bloqueados.includes(d.id) };
  }
  return v;
}
