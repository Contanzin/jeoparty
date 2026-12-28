import { $, codigo, dinheiro, el, enviar, meusPresets, minhasPerguntas, ouvir, pintar, placar, quadro, quemFala, relogio, susto } from './comum.js';
import { editorMidia, mostrarMidia, pausarTudo } from './midia.js';
import { PRESETS } from './presets.js';

let ultimo = null;

const tentar = async (fn) => {
  $('#erro').textContent = '';
  try { await fn(); return true; } catch (e) { $('#erro').textContent = e.message; return false; }
};
const agir = (acao, dados = {}) => tentar(() => enviar('adm', { acao, ...dados }));
const botao = (textContent, onclick, className = '') => el('button', { type: 'button', textContent, onclick, className });

const apostaPorVoz = (a) => {
  const valor = el('input', { type: 'number', min: a.min, max: a.max, required: true });
  const form = el('form', { className: 'linha' },
    el('label', {}, `Se a pessoa falar a aposta, digite aqui (${dinheiro(a.min)} a ${dinheiro(a.max)})`, valor), el('button', { textContent: 'Apostar por ela' }));
  form.onsubmit = (ev) => { ev.preventDefault(); agir('apostar', { valor: valor.valueAsNumber }); };
  return form;
};

const atual = (a) => el('div', { className: 'carta' },
  el('p', { className: 'miudo', textContent: `${a.final ? 'Pergunta final: ' : ''}${a.categoria}${a.valor === null ? '' : `, ${a.especial ? 'aposta de ' : ''}${dinheiro(a.valor)}`}` }),
  a.fase === 'aposta' ? el('p', { className: 'vez', textContent: `Hora da Virada! ${quemFala(a.quem)} está apostando. Não leia a pergunta ainda.` }) : null,
  el('p', { className: 'enunciado', textContent: a.pergunta }),
  el('p', { className: 'gabarito', textContent: `Resposta: ${a.resposta || '(não preenchida)'}` }),
  a.fase === 'respondendo' ? el('p', { className: 'vez', textContent: `${quemFala(a.quem)} está respondendo` }) : null,
  a.fase === 'aberto' ? el('p', { textContent: 'Buzina liberada. Esperando alguém apertar.' }) : null,
  el('div', { className: 'acoes' }, ...{
    aposta: () => [apostaPorVoz(a), botao('Voltar sem gastar', () => agir('cancelar'))],
    lendo: () => [botao(a.especial ? 'Já li: iniciar o tempo' : 'Já li: liberar buzina', () => agir('liberar'), 'principal'), botao('Voltar sem gastar', () => agir('cancelar'))],
    aberto: () => [botao('Ninguém sabe: revelar', () => agir('revelar'), 'principal')],
    respondendo: () => [
      botao(`Certo, +${dinheiro(a.valor)}`, () => agir('julgar', { id: a.quem.id, certo: true }), 'principal'),
      botao(`Errado, −${dinheiro(a.valor)}`, () => agir('julgar', { id: a.quem.id, certo: false }), 'errado')],
    revelado: () => [botao(a.final ? 'Mostrar resultado' : 'Voltar ao quadro', () => agir('fechar'), 'principal')],
  }[a.fase]()));

const PROXIMO = {
  quadro: ['Ir para o próximo quadro', 'Ir para o próximo quadro? As perguntas que sobraram neste ficam de fora.'],
  final: ['Ir para a pergunta final', 'Ir para a pergunta final? As perguntas que sobraram ficam de fora.'],
  fim: ['Encerrar e mostrar resultado', 'Encerrar o jogo e mostrar o resultado?'],
};

const copiar = async (campo, b) => {
  campo.select();
  // Fora de https o navegador não libera a área de transferência; aí vale o jeito antigo.
  if (navigator.clipboard) await navigator.clipboard.writeText(campo.value).catch(() => {});
  else document.execCommand('copy');
  b.textContent = 'Copiado';
  setTimeout(() => { b.textContent = 'Copiar link'; }, 1500);
};

$('#codigo').textContent = codigo;
ouvir((v) => {
  if (v && !v.adm) return location.reload(); // o cookie mudou: vira jogador
  ultimo = v;
  $('#fechada').hidden = !!v;
  $('#painel').hidden = !v;
  if (!v) return;
  const { sala } = v;
  pintar($('#convite'), v.links, (links) => links.map((link) => {
    const campo = el('input', { value: link, readOnly: true, onfocus: () => campo.select() });
    campo.setAttribute('aria-label', 'Link para os convidados');
    const b = botao('Copiar link', () => copiar(campo, b));
    return el('div', { className: 'linha' }, campo, b);
  }));
  susto(sala);
  relogio(sala.restam);

  // Fora do painel da pergunta: a música não recomeça quando a tela muda de fase.
  pintar($('#midia'), sala.atual?.midia ?? null, mostrarMidia);
  if (sala.atual?.fase === 'respondendo') pausarTudo();
  pintar($('#jogo'), {
    fim: sala.fim, atual: sala.atual, vez: sala.vez, rodada: sala.rodada, total: sala.totalRodadas, proximo: sala.proximo,
    quadro: { valores: sala.valores, categorias: sala.categorias, especiais: sala.especiais, podeEscolher: !!sala.vez },
  }, (d) => {
    if (d.fim) return [el('p', { textContent: 'Jogo encerrado. Todos estão vendo o resultado.' }), botao('Voltar ao jogo', () => agir('retomar'))];
    if (d.atual) return atual(d.atual);
    const [rotulo, aviso] = PROXIMO[d.proximo];
    const sobrou = d.quadro.categorias.some((c) => c.casas.includes('livre'));
    return [
      el('p', { textContent: `Quadro ${d.rodada + 1} de ${d.total}. ${d.vez ? `${quemFala(d.vez)} escolhe, ou você clica por essa pessoa.` : 'Mande o link ou o código. Quando todos entrarem, sorteie quem começa.'}` }),
      ...(d.vez ? [] : [botao('Sortear quem começa', () => agir('sortearVez'), 'principal')]),
      quadro(d.quadro, (c, q) => agir('abrir', { c, q })),
      el('p', { className: 'miudo', textContent: '★ marca a Hora da Virada. Só você vê.' }),
      botao(rotulo, () => (!sobrou || confirm(aviso)) && agir('avancar', { esperado: d.proximo, rodada: d.rodada }), sobrou ? '' : 'principal')];
  });

  pintar($('#pessoas'), { modo: sala.modo, times: sala.times, jogadores: sala.jogadores, vez: sala.vez?.id }, (d) => {
    const nomeTime = (id) => d.times.find((t) => t.id === id)?.nome;
    const ajustes = (x) => [
      el('b', { textContent: dinheiro(x.pontos) }),
      botao('−100', () => agir('ajustar', { id: x.id, delta: -100 })), botao('+100', () => agir('ajustar', { id: x.id, delta: 100 }))];
    const acoes = (j) => [
      d.vez === j.id ? el('em', { textContent: 'na vez' }) : botao('Dar a vez', () => agir('darVez', { id: j.id })),
      botao('Remover', () => confirm(`Remover ${j.nome} da sala?`) && agir('remover', { id: j.id }), 'discreto')];
    const linha = (nome, ...resto) => el('li', {}, el('span', { textContent: nome }), ...resto);
    const equipes = d.modo === 'equipes';
    return [
      el('h2', { textContent: `Placar, ${d.jogadores.length} na sala` }),
      d.jogadores.length ? null : el('p', { textContent: 'Ninguém entrou ainda.' }),
      el('ul', {}, ...placar(d).map((x) => linha(x.nome, ...ajustes(x), ...(equipes ? [] : acoes(x))))),
      equipes ? el('ul', {}, ...d.jogadores.map((j) => linha(`${j.nome} (${nomeTime(j.time)})`, ...acoes(j)))) : null,
    ].filter(Boolean);
  });
});

$('#reiniciar').addEventListener('click', () =>
  confirm('Começar outra partida? O placar zera e todas as perguntas voltam.') && agir('reiniciar'));
$('#apagar').addEventListener('click', () =>
  confirm('Fechar a sala? O jogo acaba para todo mundo e não dá para desfazer.') && tentar(() => enviar('apagar')));

// ---------- Editor ----------
// É montado ao abrir e não acompanha o jogo ao vivo, para não apagar o que está sendo digitado.
const MAX_QUADROS = 3;
const campo = (rotulo, classe, value, extra = {}, tag = 'input') => el('label', {}, rotulo, el(tag, { className: classe, value, ...extra }));
const numero = (rotulo, classe, value, min, max) => campo(rotulo, classe, value, { type: 'number', min, max, step: 1, required: true });
const vazio = (n) => ({
  valores: [100, 200, 300, 400, 500].map((v) => v * n), especiais: Math.min(n, 2),
  categorias: Array.from({ length: 6 }, () => ({ nome: '', perguntas: Array.from({ length: 5 }, () => ({ pergunta: '', resposta: '' })) })),
});

const texto = (n, c) => n.querySelector(c).value;
const num = (n, c) => n.querySelector(c).valueAsNumber;
const lerQuadro = (d) => ({
  valores: [...d.querySelectorAll('.ed-valor')].map((x) => x.valueAsNumber),
  especiais: num(d, '.ed-especiais'),
  categorias: [...d.querySelectorAll('.ed-categoria')].map((c) => ({
    nome: texto(c, '.ed-nome'),
    perguntas: [...c.querySelectorAll('.par')].map((p) => ({ pergunta: texto(p, '.ed-pergunta'), resposta: texto(p, '.ed-resposta'), midia: p.midia })),
  })),
});

// Preset = os 6 temas de um quadro. Os valores e as Horas da Virada continuam os do quadro.
const meus = () => meusPresets.ler() ?? [];
const opcoes = (lista, tipo) => lista.map((p, i) => el('option', { value: `${tipo}${i}`, textContent: p.nome }));
const listarPresets = (select) => select.replaceChildren(
  el('optgroup', { label: 'Prontos' }, ...opcoes(PRESETS, 'p')),
  ...(meus().length ? [el('optgroup', { label: 'Meus' }, ...opcoes(meus(), 'm'))] : []));
const guardarPresets = (lista) => {
  if (!meusPresets.guardar(lista)) return alert('Seu navegador não deixou guardar o preset.');
  document.querySelectorAll('.ed-preset').forEach((s) => { const antes = s.value; listarPresets(s); s.value = antes; if (!s.value) s.selectedIndex = 0; s.onchange(); });
  return true;
};
const escolherPreset = (i) => {
  const select = el('select', { className: 'ed-preset' });
  const doBotao = (b) => b.target.closest('.ed-quadro');
  const apagar = botao('Apagar preset', () => {
    const k = Number(select.value.slice(1));
    if (confirm(`Apagar o preset "${meus()[k].nome}"?`)) guardarPresets(meus().filter((_, j) => j !== k));
  }, 'discreto');
  select.onchange = () => { apagar.hidden = select.value[0] !== 'm'; };
  listarPresets(select);
  select.onchange();
  return el('div', { className: 'linha' },
    el('label', {}, 'Preset de perguntas', select),
    botao('Usar neste quadro', (ev) => {
      const { nome, categorias } = (select.value[0] === 'm' ? meus() : PRESETS)[select.value.slice(1)];
      if (!confirm(`Trocar os temas do quadro ${i + 1} por "${nome}"?`)) return;
      const antigo = doBotao(ev);
      const novo = editorQuadro({ ...lerQuadro(antigo), categorias }, i);
      novo.open = true;
      novo.querySelector('.ed-preset').value = select.value;
      novo.querySelector('.ed-preset').onchange();
      antigo.replaceWith(novo);
      mudou();
    }),
    botao('Salvar como preset', (ev) => {
      const nome = prompt('Nome do preset:')?.trim().slice(0, 40);
      if (!nome) return;
      const lista = meus();
      const k = lista.findIndex((p) => p.nome.toLowerCase() === nome.toLowerCase());
      if (k >= 0 && !confirm(`Já existe "${lista[k].nome}". Substituir?`)) return;
      const novo = { nome, categorias: lerQuadro(doBotao(ev)).categorias };
      if (guardarPresets(k >= 0 ? lista.with(k, novo) : [...lista, novo])) $('#salvo').textContent = `Preset "${nome}" guardado neste navegador.`;
    }),
    apagar);
};

const comMidia = (bloco, midia) => {
  bloco.midia = midia;
  bloco.append(editorMidia(bloco, mudou));
  return bloco;
};

const editorQuadro = (d, i) => el('details', { className: 'ed-quadro' },
  el('summary', { textContent: `Quadro ${i + 1}` }),
  escolherPreset(i),
  el('fieldset', { className: 'valores' }, el('legend', { textContent: 'Valor de cada linha' }),
    ...d.valores.map((v, q) => numero(`Linha ${q + 1}`, 'ed-valor', v, 5, 100000))),
  numero('Quantas Horas da Virada escondidas (0 a 6)', 'ed-especiais', d.especiais, 0, 6),
  ...d.categorias.map((c, k) => el('details', { className: 'ed-categoria' },
    el('summary', { textContent: `Tema ${k + 1}: ${c.nome || 'vazio'}` }),
    campo('Nome do tema', 'ed-nome', c.nome, { maxLength: 40 }),
    ...c.perguntas.map((p, q) => comMidia(el('div', { className: 'par' },
      campo(`Pergunta ${q + 1}`, 'ed-pergunta', p.pergunta, { maxLength: 300 }, 'textarea'),
      campo('Resposta', 'ed-resposta', p.resposta, { maxLength: 150 })), p.midia)))));

const mudou = () => { $('#salvo').textContent = 'Alterações não salvas'; };
const botoesQuadros = () => {
  const n = document.querySelectorAll('.ed-quadro').length;
  $('#mais').hidden = n >= MAX_QUADROS;
  $('#menos').hidden = n <= 1;
};

$('#editor').addEventListener('toggle', () => {
  if (!$('#editor').open) return;
  $('#salvo').textContent = '';
  const { tempo, quadros, final } = ultimo.config;
  $('#campos').replaceChildren(
    numero('Tempo para responder, em segundos', 'ed-tempo', tempo, 5, 300),
    el('div', { id: 'quadros' }, ...quadros.map(editorQuadro)),
    el('div', { className: 'linha' },
      el('button', { type: 'button', id: 'mais', textContent: 'Adicionar quadro', onclick: () => {
        const n = document.querySelectorAll('.ed-quadro').length;
        $('#quadros').append(editorQuadro(vazio(n + 1), n)); // 2º vale o dobro, 3º o triplo
        botoesQuadros(); mudou();
      } }),
      el('button', { type: 'button', id: 'menos', textContent: 'Remover o último quadro', onclick: () => {
        if (!confirm('Remover o último quadro e as perguntas dele?')) return;
        $('#quadros').lastElementChild.remove();
        botoesQuadros(); mudou();
      } })),
    comMidia(el('fieldset', { className: 'ed-final' }, el('legend', { textContent: 'Pergunta final' }),
      el('label', { className: 'opcao' }, el('input', { type: 'checkbox', id: 'final-ativa', checked: final.ativa }), 'Terminar com uma pergunta final'),
      numero('Valor', 'ed-valor-final', final.valor, 5, 100000),
      campo('Tema', 'ed-nome', final.categoria, { maxLength: 40 }),
      campo('Pergunta', 'ed-pergunta', final.pergunta, { maxLength: 300 }, 'textarea'),
      campo('Resposta', 'ed-resposta', final.resposta, { maxLength: 150 })), final.midia));
  botoesQuadros();
});
$('#campos').addEventListener('input', (ev) => { if (!ev.target.matches('.ed-preset, .ed-livre')) mudou(); });
$('#perguntas').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const ruim = ev.target.querySelector('input:invalid, textarea:invalid');
  if (ruim) {
    ruim.closest('details').open = true;
    return ruim.reportValidity();
  }
  const f = $('.ed-final');
  const config = {
    tempo: num(document, '.ed-tempo'),
    quadros: [...document.querySelectorAll('.ed-quadro')].map(lerQuadro),
    final: { ativa: $('#final-ativa').checked, valor: num(f, '.ed-valor-final'), categoria: texto(f, '.ed-nome'), pergunta: texto(f, '.ed-pergunta'), resposta: texto(f, '.ed-resposta'), midia: f.midia },
  };
  const tarde = ultimo.sala.comecou;
  if (!(await agir('salvarConfig', { config }))) return;
  minhasPerguntas.guardar(config);
  $('#salvo').textContent = tarde ? 'Salvo. Vale a partir da próxima partida.' : 'Tudo salvo.';
});
