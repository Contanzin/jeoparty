// Botões de quem apresenta, usados no painel e na tela de apresentação.
import { $, dinheiro, el, enviar } from './comum.js';

export const tentar = async (fn) => {
  $('#erro').textContent = '';
  try { await fn(); return true; } catch (e) { $('#erro').textContent = e.message; return false; }
};
export const agir = (acao, dados = {}) => tentar(() => enviar('adm', { acao, ...dados }));
export const botao = (textContent, onclick, className = '') => el('button', { type: 'button', textContent, onclick, className });

const apostaPorVoz = (a) => {
  const valor = el('input', { type: 'number', min: a.min, max: a.max, required: true });
  const form = el('form', { className: 'linha' },
    el('label', {}, `Se a pessoa falar a aposta, digite aqui (${dinheiro(a.min)} a ${dinheiro(a.max)})`, valor), el('button', { textContent: 'Apostar por ela' }));
  form.onsubmit = (ev) => { ev.preventDefault(); agir('apostar', { valor: valor.valueAsNumber }); };
  return form;
};

const voltar = () => botao('Voltar sem gastar', () => agir('cancelar'));
export const acoesDaPergunta = (a) => ({
  aposta: () => [apostaPorVoz(a), voltar()],
  lendo: () => [botao(a.especial ? 'Já li: iniciar o tempo' : 'Já li: liberar buzina', () => agir('liberar'), 'principal'), voltar()],
  aberto: () => [botao('Ninguém sabe: revelar', () => agir('revelar'), 'principal'), ...(a.tentaram || a.final ? [] : [voltar()])],
  respondendo: () => [
    botao(`Certo, +${dinheiro(a.valor)}`, () => agir('julgar', { id: a.quem.id, certo: true }), 'certo'),
    botao(`Errado, −${dinheiro(a.valor)}`, () => agir('julgar', { id: a.quem.id, certo: false }), 'errado')],
  revelado: () => [botao(a.final ? 'Mostrar resultado' : 'Voltar ao quadro', () => agir('fechar'), 'principal')],
}[a.fase]());

const PROXIMO = {
  quadro: ['Ir para o próximo quadro', 'Ir para o próximo quadro? As perguntas que sobraram neste ficam de fora.'],
  final: ['Ir para a pergunta final', 'Ir para a pergunta final? As perguntas que sobraram ficam de fora.'],
  fim: ['Encerrar e mostrar resultado', 'Encerrar o jogo e mostrar o resultado?'],
};
export const botaoSortear = () => botao('Sortear quem começa', () => agir('sortearVez'), 'principal');
export const botaoAvancar = ({ proximo, rodada, categorias }) => {
  const [rotulo, aviso] = PROXIMO[proximo];
  const sobrou = categorias.some((c) => c.casas.includes('livre'));
  return botao(rotulo, () => (!sobrou || confirm(aviso)) && agir('avancar', { esperado: proximo, rodada }), sobrou ? '' : 'principal');
};
