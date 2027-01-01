import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as j from './jogo.js';
import { extensaoDe, pedaco } from './midia.js';
import { PRESETS } from './public/presets.js';

const quadro = (valores, especiais = 0) => ({
  valores, especiais,
  categorias: [{ nome: 'Teste', perguntas: valores.map((v) => ({ pergunta: `P${v}`, resposta: `SEGREDO${v}` })) }],
});
const config = (especiais = 0) => ({
  tempo: 30,
  quadros: [quadro([100, 200, 300, 400, 500], especiais), quadro([200, 400, 600, 800, 1000])],
  final: { ativa: true, valor: 2000, categoria: 'Final', pergunta: 'PF', resposta: 'SEGREDOF' },
});
const montar = (cfg = config()) => {
  const s = j.novaSala('individual', [], cfg);
  const ana = j.entrar(s, 'Ana', null, 'tok-ana');
  const bia = j.entrar(s, 'Bia', null, 'tok-bia');
  return { s, ana, bia };
};

test('só quem está na vez escolhe; quem acerta ganha a vez', () => {
  const { s, ana, bia } = montar();
  assert.throws(() => j.entrar(s, 'ana', null, 'x'), /nome/);
  assert.throws(() => j.abrir(s, 0, 1), /quem escolhe/);
  j.darVez(s, ana.id);
  assert.throws(() => j.abrir(s, 0, 1, bia), /sua vez/);
  j.abrir(s, 0, 1, ana);
  assert.throws(() => j.buzinar(s, ana), /fechada/);
  j.liberar(s);
  j.buzinar(s, ana);
  assert.throws(() => j.buzinar(s, bia), /fechada/);
  j.julgar(s, ana.id, false);
  assert.equal(ana.pontos, -200);
  assert.throws(() => j.buzinar(s, ana), /já tentou/);
  j.buzinar(s, bia);
  assert.throws(() => j.julgar(s, ana.id, false), /já foi julgada/); // clique duplo
  j.julgar(s, bia.id, true);
  assert.equal(bia.pontos, 200);
  assert.equal(s.vez, bia.id);
  j.fechar(s);
  assert.throws(() => j.abrir(s, 0, 1), /já foi usada/); // sem jogador = adm
  j.abrir(s, 0, 0);
});

test('aposta surpresa: limites, sem buzina, ganha ou perde o apostado', () => {
  const { s, ana, bia } = montar(config(1));
  assert.equal(s.especiais[0].length, 1);
  s.especiais[0] = ['0-0'];
  j.darVez(s, ana.id);
  j.abrir(s, 0, 0, ana);
  assert.equal(s.atual.fase, 'aposta');
  const pub = JSON.stringify(j.visao(s, null, { token: 'tok-bia' }));
  assert.doesNotMatch(pub, /P100|SEGREDO|especiais/);
  assert.throws(() => j.apostar(s, 100, bia), /na vez/);
  assert.throws(() => j.apostar(s, 501, ana), /de 5 a 500/); // tem 0: vale o maior valor do quadro
  assert.throws(() => j.apostar(s, 4, ana), /de 5/);
  ana.pontos = 900;
  assert.throws(() => j.apostar(s, 901, ana), /900/);
  j.apostar(s, 900, ana);
  j.liberar(s);
  assert.throws(() => j.buzinar(s, bia), /fechada/);
  assert.ok(j.visao(s, null).sala.restam > 29_000);
  j.julgar(s, ana.id, false);
  assert.equal(ana.pontos, 0);
  assert.equal(s.atual.fase, 'revelado');
});

test('quadros em sequência e pergunta final', () => {
  const { s, ana } = montar();
  j.darVez(s, ana.id);
  j.avancar(s, 'quadro', 0);
  assert.throws(() => j.avancar(s, 'quadro', 0), /já avançou/); // clique duplo
  j.abrir(s, 0, 4);
  assert.equal(s.atual.valor, 1000);
  j.cancelar(s);
  j.avancar(s, 'final', 1);
  j.liberar(s);
  j.buzinar(s, ana);
  j.julgar(s, ana.id, true);
  j.fechar(s);
  assert.equal(ana.pontos, 2000);
  assert.ok(s.fim);
});

test('equipes: dinheiro e bloqueio valem para a equipe toda', () => {
  const s = j.novaSala('equipes', ['Azul', 'Ouro'], config());
  assert.throws(() => j.entrar(s, 'Ana', 't9', 'a'), /equipe/);
  const ana = j.entrar(s, 'Ana', 't1', 'a');
  const bia = j.entrar(s, 'Bia', 't1', 'b');
  const caio = j.entrar(s, 'Caio', 't2', 'c');
  j.sortearVez(s);
  j.abrir(s, 0, 4);
  j.liberar(s);
  j.buzinar(s, ana);
  j.julgar(s, ana.id, false);
  assert.throws(() => j.buzinar(s, bia), /já tentou/);
  j.buzinar(s, caio);
  j.julgar(s, caio.id, true);
  assert.deepEqual(s.times.map((t) => t.pontos), [-500, 500]);
});

test('quem sai no meio não trava o jogo', () => {
  const { s, ana, bia } = montar(config(1));
  s.especiais[0] = ['0-0'];
  j.darVez(s, ana.id);
  j.abrir(s, 0, 0);
  j.remover(s, ana.id);
  assert.equal(s.atual, null);
  assert.equal(s.vez, bia.id);
  j.abrir(s, 0, 1);
  j.liberar(s);
  j.buzinar(s, bia);
  j.remover(s, bia.id);
  assert.equal(s.atual.fase, 'aberto');
  assert.equal(s.vez, null);
});

test('visão pública não vaza resposta, token, perguntas fechadas nem apostas', () => {
  const { s, ana } = montar(config(1));
  s.especiais[0] = ['0-4'];
  j.darVez(s, ana.id);
  j.abrir(s, 0, 0);
  assert.doesNotMatch(JSON.stringify(j.visao(s, config(), { token: 'tok-ana' })), /SEGREDO|tok-ana|P200|especiais|config/);
  const adm = JSON.stringify(j.visao(s, config(), { adm: true }));
  assert.match(adm, /SEGREDO100/);
  assert.doesNotMatch(adm, /tok-ana/);
});

test('trocar o quadro vale na hora, mesmo no meio da partida', () => {
  const { s, ana } = montar(config(1));
  s.especiais[0] = ['0-4'];
  j.darVez(s, ana.id);
  for (const q of [0, 1]) { j.abrir(s, 0, q); j.liberar(s); j.revelar(s); j.fechar(s); }
  ana.pontos = 300;
  const nova = config(1);
  nova.quadros[0].categorias[0].perguntas[0] = { pergunta: 'NOVA', resposta: 'R' };
  nova.quadros[1].categorias[0].nome = 'Outro tema';
  j.abrir(s, 0, 2);
  assert.throws(() => j.trocarConfig(s, nova), /Feche/);
  j.cancelar(s);
  j.trocarConfig(s, nova);
  assert.deepEqual([s.usadas, s.especiais[0], ana.pontos, s.vez], [['0-1'], ['0-4'], 300, ana.id]);
  j.abrir(s, 0, 0);
  assert.equal(j.visao(s, nova).sala.atual?.pergunta, 'NOVA');
  j.cancelar(s);
  j.avancar(s, 'quadro', 0);
  assert.equal(j.visao(s, nova).sala.categorias[0].nome, 'Outro tema');
  assert.throws(() => j.trocarConfig(s, { ...nova, quadros: nova.quadros.slice(0, 1) }), /remover/);
});

test('quem apresenta escolhe a casa da Hora da Virada', () => {
  const { s, ana } = montar();
  j.marcarVirada(s, 0, 3);
  j.marcarVirada(s, 0, 1);
  j.marcarVirada(s, 0, 1);
  assert.deepEqual(s.especiais[0], ['0-3']);
  assert.throws(() => j.marcarVirada(s, 5, 0), /vazia/);
  j.darVez(s, ana.id);
  j.abrir(s, 0, 3);
  assert.equal(s.atual.fase, 'aposta');
  assert.throws(() => j.marcarVirada(s, 0, 0), /Feche/);
});

test('reiniciar mantém pessoas e equipes, zera o resto', () => {
  const s = j.novaSala('equipes', ['Azul', 'Ouro'], config());
  const ana = j.entrar(s, 'Ana', 't2', 'a');
  j.ajustar(s, 't2', 500);
  j.darVez(s, ana.id);
  j.abrir(s, 0, 0);
  const n = j.reiniciar(s, config());
  assert.deepEqual(n.times.map((t) => [t.nome, t.pontos]), [['Azul', 0], ['Ouro', 0]]);
  assert.equal(n.jogadores[0].time, 't2');
  assert.deepEqual([n.rodada, n.usadas, n.atual, n.fim], [0, [], null, false]);
  assert.equal(n.vez, null);
});

test('presets: 6 temas de 5 perguntas, sem repetição, e as regras de palavras valem', () => {
  const limpo = (t) => t.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase();
  const vistas = new Set();
  const regras = {
    'A resposta contém "cap"': (r) => r.includes('cap'),
    'A resposta contém "mar"': (r) => r.includes('mar'),
    'A resposta contém "sol"': (r) => r.includes('sol'),
    Palíndromos: (r) => r === [...r].reverse().join(''),
    'Começa e termina com A': (r) => /^a.*a$/.test(r),
    'Só usa letras de "FELIZ ANO NOVO"': (r) => {
      const sobra = [...'felizanonovo'];
      return [...r].every((l) => sobra.includes(l) && sobra.splice(sobra.indexOf(l), 1));
    },
  };
  let conferidas = 0;
  for (const p of PRESETS) {
    assert.equal(p.categorias.length, 6, p.nome);
    for (const c of p.categorias) {
      assert.ok(c.nome && c.nome.length <= 40, c.nome);
      assert.equal(c.perguntas.length, 5, c.nome);
      if (regras[c.nome]) conferidas++;
      for (const { pergunta, resposta, midia } of c.perguntas) {
        assert.ok(pergunta && pergunta.length <= 300 && resposta && resposta.length <= 150, pergunta);
        const chave = pergunta + (midia?.src ?? '');
        assert.ok(!vistas.has(chave), chave);
        vistas.add(chave);
        if (midia?.tipo === 'imagem') assert.ok(existsSync(new URL(`public${midia.src}`, import.meta.url)), midia.src);
        if (regras[c.nome]) assert.ok(regras[c.nome](limpo(resposta)), `${c.nome}: ${resposta}`);
      }
    }
  }
  assert.equal(conferidas, Object.keys(regras).length);
});

test('silhueta: a foto original só chega ao convidado na revelação', () => {
  const cfg = config();
  cfg.quadros[0].categorias[0].perguntas[0].midia = { tipo: 'imagem', src: '/midia/ORIGINAL.png', sombra: '/midia/SOMBRA.png' };
  const { s, ana } = montar(cfg);
  const ve = (o) => JSON.stringify(j.visao(s, cfg, o).sala);
  j.darVez(s, ana.id);
  assert.doesNotMatch(ve({ token: 'tok-ana' }), /ORIGINAL|SOMBRA/);
  j.abrir(s, 0, 0);
  assert.match(ve({ token: 'tok-ana' }), /SOMBRA/);
  assert.doesNotMatch(ve({ token: 'tok-ana' }), /ORIGINAL/);
  assert.match(ve({ adm: true }), /ORIGINAL/);
  j.liberar(s);
  j.revelar(s);
  assert.match(ve({ token: 'tok-ana' }), /ORIGINAL/);
});

test('mídia: tipo pelo conteúdo e entrega em pedaços', () => {
  const b = (s) => Buffer.from(s, 'latin1');
  assert.equal(extensaoDe(b('\x89PNG....')), 'png');
  assert.equal(extensaoDe(b('RIFF....WEBP')), 'webp');
  assert.equal(extensaoDe(b('....ftypM4A ')), 'm4a');
  assert.equal(extensaoDe(b('....ftypisom')), 'mp4');
  assert.equal(extensaoDe(b('ID3....')), 'mp3');
  for (const ruim of ['', '<svg onload=x>', '<html>', '....ftypheic', 'MZ......']) assert.equal(extensaoDe(b(ruim)), null);
  assert.deepEqual(pedaco('bytes=0-1', 100), [0, 1]);
  assert.deepEqual(pedaco('bytes=90-', 100), [90, 99]);
  assert.deepEqual(pedaco('bytes=-10', 100), [90, 99]);
  assert.equal(pedaco('bytes=100-', 100), false);
  assert.equal(pedaco(undefined, 100), null);
});

test('buzina livre: abre sem leitura, vale na final, não muda a Hora da Virada e fica na próxima partida', () => {
  const { s, ana } = montar(config(1));
  s.especiais[0] = ['0-0'];
  j.darVez(s, ana.id);
  j.abrir(s, 0, 1);
  assert.equal(s.atual.fase, 'lendo');
  j.definirBuzina(s, true); // ligar no meio da leitura já abre
  assert.equal(s.atual.fase, 'aberto');
  j.cancelar(s); // escolheu errado e ninguém tentou
  j.abrir(s, 0, 1);
  j.buzinar(s, ana);
  assert.throws(() => j.cancelar(s), /voltar/);
  j.julgar(s, ana.id, false);
  assert.throws(() => j.cancelar(s), /voltar/); // já valeu dinheiro
  j.revelar(s);
  j.fechar(s);
  j.abrir(s, 0, 0);
  assert.equal(s.atual.fase, 'aposta');
  j.apostar(s, 100);
  assert.equal(s.atual.fase, 'lendo');
  j.cancelar(s);
  j.avancar(s, 'quadro', 0);
  j.avancar(s, 'final', 1);
  assert.equal(s.atual.fase, 'aberto');
  assert.equal(j.reiniciar(s, config()).buzinaLivre, true);
});

test('certo e errado chegam a todas as telas, um aviso por julgamento', () => {
  const { s, ana, bia } = montar();
  j.darVez(s, ana.id);
  j.abrir(s, 0, 1);
  j.liberar(s);
  assert.equal(j.visao(s, null).sala.veredito, null);
  j.buzinar(s, ana);
  j.julgar(s, ana.id, false);
  const v1 = j.visao(s, null).sala.veredito;
  assert.deepEqual({ ...v1, id: 0 }, { id: 0, certo: false, valor: 200, nome: 'Ana', time: null });
  j.buzinar(s, bia);
  j.julgar(s, bia.id, true);
  const v2 = j.visao(s, null).sala.veredito;
  assert.ok(v2.certo && v2.id !== v1.id);
});

test('servidor liga mesmo com sala vencida guardada, e a apaga', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'jeoparty-'));
  const velha = join(pasta, 'ABCD.json');
  writeFileSync(velha, JSON.stringify({ codigo: 'ABCD', dono: 'x', config: config(), sala: j.novaSala('individual', [], config()), visto: 0 }));
  const p = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '0', SALAS: pasta, MIDIA: join(pasta, 'midia') } });
  const [saida] = await Promise.race([once(p.stdout, 'data'), once(p, 'exit').then(() => ['caiu'])]);
  assert.match(String(saida), /no ar/);
  assert.equal(existsSync(velha), false);
  p.kill();
  await once(p, 'exit');
  rmSync(pasta, { recursive: true });
});

test('código de apresentador: devolve o comando em outro aparelho e não aparece para mais ninguém', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'jeoparty-'));
  const porta = 20_000 + Math.floor(Math.random() * 20_000);
  const p = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(porta), SALAS: pasta, MIDIA: join(pasta, 'midia') } });
  try {
    await once(p.stdout, 'data');
    const pedir = (letra, caminho, corpo) => fetch(`http://localhost:${porta}${caminho}`, {
      headers: { Cookie: `id=${letra.repeat(43)}`, 'Content-Type': 'application/json' }, ...(corpo && { method: 'POST', body: JSON.stringify(corpo) }),
    });
    const { codigo } = await (await pedir('a', '/api/criar', { modo: 'individual', times: [], config: null })).json();
    const ver = async (letra, extra = '') => (await pedir(letra, `/estado?sala=${codigo}&v=${extra}`)).json();
    const { codigoAdm } = await ver('a');
    assert.match(codigoAdm, /^[A-Z]{6}$/);
    for (const v of [await ver('b'), await ver('a', '&tela=1')]) assert.ok(!JSON.stringify(v).includes(codigoAdm));
    const assumir = (letra, codigoAdm) => pedir(letra, `/api/assumir?sala=${codigo}`, { codigoAdm });
    const errado = codigoAdm === 'AAAAAA' ? 'BBBBBB' : 'AAAAAA';
    assert.equal((await assumir('b', errado)).status, 403);
    assert.equal((await ver('b')).adm, false);
    assert.equal((await assumir('b', codigoAdm.toLowerCase())).status, 200);
    assert.deepEqual([(await ver('a')).adm, (await ver('b')).adm, (await ver('c')).adm], [true, true, false]);
    for (let i = 0; i < 29; i++) await assumir('c', errado);
    assert.equal((await assumir('c', codigoAdm)).status, 429);
  } finally {
    p.kill();
    await once(p, 'exit');
    rmSync(pasta, { recursive: true });
  }
});
