import { tocar } from './sons.js';

// Cria elementos sempre com texto puro: nome de convidado nunca vira HTML.
export function el(tag, props = {}, ...filhos) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...filhos.filter((f) => f != null));
  return n;
}
export const $ = (seletor) => document.querySelector(seletor);

// Só redesenha quando os dados daquela parte mudam, para não perder foco nem clique.
const vistos = new WeakMap();
export function pintar(alvo, dados, desenhar) {
  const chave = JSON.stringify(dados);
  if (vistos.get(alvo) === chave) return;
  vistos.set(alvo, chave);
  alvo.replaceChildren(...[desenhar(dados)].flat());
}

// A sala é o código no endereço: site.com/ABCD ou site.com/ABCD/tela
export const codigo = location.pathname.split('/')[1].toUpperCase();

export async function enviar(rota, dados = {}, sala = codigo) {
  let r;
  try {
    r = await fetch(`/api/${rota}?sala=${sala}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados) });
  } catch {
    throw new Error('Sem conexão. Confira a internet e tente de novo.');
  }
  const resposta = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(resposta.erro ?? 'Algo deu errado. Tente de novo.');
  return resposta;
}

// Fica perguntando ao servidor se algo mudou; ele só responde quando muda. Se a conexão cair, volta sozinho.
// Chama aoMudar(null) quando a sala não existe ou terminou.
export async function ouvir(aoMudar, extra = '') {
  const aviso = document.body.appendChild(el('p', { className: 'queda', hidden: true, textContent: 'Reconectando…' }));
  aviso.setAttribute('role', 'status');
  let v = '';
  for (;;) {
    let dados;
    try {
      const r = await fetch(`/estado?sala=${codigo}&v=${v}${extra}`, { signal: AbortSignal.timeout(30_000) });
      if (r.status === 404) { aviso.hidden = true; return aoMudar(null); }
      if (!r.ok) throw new Error(r.status);
      aviso.hidden = true;
      if (r.status === 204) continue;
      dados = await r.json();
    } catch {
      aviso.hidden = false;
      await new Promise((ok) => setTimeout(ok, 1500));
      continue;
    }
    v = dados.v;
    aoMudar(dados);
  }
}

// As perguntas e os presets de quem apresenta ficam no próprio navegador e já vêm prontos na próxima sala.
// `guardar` devolve false se o navegador não deixar (sem espaço ou bloqueado).
const guardado = (chave) => ({
  ler: () => { try { return JSON.parse(localStorage.getItem(chave)); } catch { return null; } },
  guardar: (dados) => { try { localStorage.setItem(chave, JSON.stringify(dados)); return true; } catch { return false; } },
});
export const minhasPerguntas = guardado('perguntas');
export const meusPresets = guardado('presets');
export const minhaSala = guardado('sala'); // { codigo, codigoAdm } da última sala que este navegador apresentou

export const placar = (sala) =>
  [...(sala.modo === 'equipes' ? sala.times : sala.jogadores)].sort((a, b) => b.pontos - a.pontos);
export const quemFala = (q) => (q.time ? `${q.nome} (${q.time})` : q.nome);

export const dinheiro = (v) => `${v < 0 ? '−' : ''}$${Math.abs(v).toLocaleString('pt-BR')}`;

let montado = null; // a entrada animada só acontece uma vez por quadro

// O mesmo quadro para jogador e adm: em colunas na tela larga, em linhas por tema no celular.
export const quadro = ({ valores, categorias, podeEscolher, rodada, especiais = [] }, aoEscolher) => {
  const n = el('div', { className: `quadro${montado === rodada ? '' : ' monta'}` }, ...categorias.flatMap((cat, c) =>
    cat.casas.every((x) => x === 'vazia') ? [] : [el('section', {},
      el('h2', { textContent: cat.nome }),
      ...cat.casas.map((casa, q) => {
        const especial = especiais.includes(`${c}-${q}`);
        const b = el('button', {
          type: 'button', className: `casa ${casa}`, disabled: !podeEscolher || casa !== 'livre',
          textContent: casa === 'livre' ? dinheiro(valores[q]) + (especial ? ' ★' : '') : '',
          onclick: () => aoEscolher(c, q),
        });
        b.setAttribute('aria-label', `${cat.nome}, ${dinheiro(valores[q])}${casa === 'livre' ? '' : ', já usada'}${especial ? ', aposta surpresa' : ''}`);
        b.style.setProperty('--i', c + q);
        return b;
      }))]));
  montado = rodada;
  return n;
};

// O servidor manda quanto falta (não a hora), então relógio errado no celular não atrapalha.
let ateQuando = null;
export function relogio(restam) {
  ateQuando = restam === null ? null : performance.now() + restam;
  bater();
}
function bater() {
  const t = $('#tempo');
  if (!t) return; // a tela inicial não tem relógio
  t.hidden = ateQuando === null;
  if (t.hidden) return;
  const s = Math.max(0, Math.ceil((ateQuando - performance.now()) / 1000));
  t.textContent = s ? `${s}s` : 'Tempo esgotado!';
  t.classList.toggle('acabando', s <= 5);
}
setInterval(bater, 200);

// Susto da aposta surpresa: só na passagem para a aposta, nunca ao recarregar a página.
let faseAnterior;
export function susto(sala) {
  const fase = sala?.atual?.fase ?? null;
  if (fase === 'aposta' && faseAnterior !== undefined && faseAnterior !== 'aposta') {
    navigator.vibrate?.([120, 60, 300]);
    tocar('virada');
    const s = el('div', { className: 'susto' }, el('strong', { textContent: 'Hora da Virada!' }), el('span', { textContent: `${quemFala(sala.atual.quem)} vai apostar` }));
    s.setAttribute('role', 'alert');
    document.body.append(s);
    setTimeout(() => s.remove(), 2800);
  }
  faseAnterior = fase;
}

// Certo ou errado: som e aviso em todos os aparelhos, uma vez por julgamento e nunca ao recarregar a página.
let ultimoVeredito;
export function veredito(sala) {
  const v = sala.veredito;
  const novo = v && ultimoVeredito !== undefined && v.id !== ultimoVeredito;
  ultimoVeredito = v?.id ?? null;
  if (!novo) return;
  tocar(v.certo ? 'certo' : 'errado');
  document.querySelector('.veredito')?.remove();
  const n = el('div', { className: `veredito ${v.certo ? 'acertou' : 'errou'}` },
    el('p', {}, el('strong', { textContent: v.certo ? 'Certo!' : 'Errado!' }), el('span', { textContent: `${quemFala(v)} ${v.certo ? '+' : '−'}${dinheiro(v.valor)}` })));
  n.setAttribute('role', 'status');
  document.body.append(n);
  setTimeout(() => n.remove(), 1900);
}
