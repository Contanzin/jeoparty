import { createServer } from 'node:http';
import { timingSafeEqual, createHash, randomBytes, randomInt } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import * as jogo from './jogo.js';
import { TIPOS_MIDIA, extensaoDe, pedaco } from './midia.js';
import { PRESETS } from './public/presets.js';

const PORTA = Number(process.env.PORT ?? 3000);
const PASTA = process.env.SALAS ?? 'salas';
const PASTA_MIDIA = process.env.MIDIA ?? 'midia';
const MAX_ARQUIVO = 50_000_000;
const MAX_MIDIA = 2_000_000_000; // tudo o que cabe na pasta de mídia
const MAX_SALAS = 200;
const VALIDADE = 24 * 3_600_000; // sala parada por um dia é apagada
const INICIAL = {
  tempo: 30,
  quadros: [1, 2].map((n) => ({ valores: [100, 200, 300, 400, 500].map((v) => v * n), especiais: n, categorias: PRESETS[n - 1].categorias })),
  final: { ativa: true, valor: 2000, categoria: 'Calendário', pergunta: 'Que papa deu nome ao calendário que usamos hoje?', resposta: 'Gregório XIII' },
};

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sem I e O, que confundem
const sortearLetras = (n) => Array.from({ length: n }, () => LETRAS[randomInt(LETRAS.length)]).join('');

// ---------- Salas ----------
// ponytail: um processo só e um arquivo JSON por sala. Para vários servidores ao mesmo tempo, use um banco.
const salas = new Map(); // código -> { codigo, donos, codigoAdm, config, sala, visto } + { v, espera, erros } só em memória
const naMemoria = (r) => Object.assign(r, { v: Date.now(), espera: new Set(), erros: { n: 0, desde: 0 } });
const arquivo = (codigo) => join(PASTA, `${codigo}.json`);

mkdirSync(PASTA, { recursive: true });
mkdirSync(PASTA_MIDIA, { recursive: true });
for (const nome of readdirSync(PASTA).filter((n) => /^[A-Z]{4}\.json$/.test(n))) {
  const { dono, ...d } = JSON.parse(readFileSync(join(PASTA, nome), 'utf8'));
  const r = naMemoria({ donos: [dono], codigoAdm: sortearLetras(6), ...d }); // salas de versões antigas só tinham `dono`
  salas.set(r.codigo, r);
}

function apagar(r) {
  salas.delete(r.codigo);
  rmSync(arquivo(r.codigo), { force: true });
  avisar(r);
}
const limparVelhas = () => { for (const r of salas.values()) if (Date.now() - r.visto > VALIDADE) apagar(r); };
limparVelhas();
setInterval(limparVelhas, 600_000).unref();

function mudou(r) {
  r.visto = Date.now();
  r.v++;
  const { v, espera, erros, ...dados } = r;
  writeFileSync(`${arquivo(r.codigo)}.tmp`, JSON.stringify(dados));
  renameSync(`${arquivo(r.codigo)}.tmp`, arquivo(r.codigo));
  avisar(r);
}

function novoCodigo() {
  let c;
  do c = sortearLetras(4); while (salas.has(c));
  return c;
}

// ---------- Validação ----------
const texto = (max) =>
  z.string().max(max * 4)
    .transform((s) => s.replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]+/gu, ' ').replace(/\s+/g, ' ').trim())
    .pipe(z.string().max(max));
const nome = texto(20).pipe(z.string().regex(/[\p{L}\p{N}\p{P}\p{S}]/u, 'Escreva seu nome.'));
const id = z.string().min(1).max(40);
const dinheiro = z.int().min(5).max(100_000);
const casa = { c: z.int().min(0).max(5), q: z.int().min(0).max(4) };
const aposta = { valor: z.int().min(1).max(10_000_000) };

// Só arquivos enviados para cá, as fotos que vêm com o jogo ou trechos do catálogo da Apple: nada de endereço qualquer na tela dos convidados.
const foto = z.string().regex(/^(\/midia\/[0-9a-f]{64}\.(png|jpg|webp|gif)|\/prato-\d\.jpg)$/);
const segundo = z.number().min(0).max(36_000).optional();
const Midia = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('imagem'), src: foto, sombra: foto.nullable() }),
  z.strictObject({
    tipo: z.enum(['audio', 'video']), inicio: segundo, fim: segundo,
    src: z.string().max(500).regex(/^(\/midia\/[0-9a-f]{64}\.(mp4|webm|mp3|m4a|ogg|wav)|https:\/\/(audio|video)-ssl\.itunes\.apple\.com\/[\w.\/%-]+)$/),
  }),
]).optional();

const Config = z.strictObject({
  tempo: z.int().min(5).max(300),
  quadros: z.array(z.strictObject({
    valores: z.array(dinheiro).length(5),
    especiais: z.int().min(0).max(6),
    categorias: z.array(z.strictObject({
      nome: texto(40),
      perguntas: z.array(z.strictObject({ pergunta: texto(300), resposta: texto(150), midia: Midia })).length(5),
    })).length(6),
  })).min(1).max(3),
  final: z.strictObject({ ativa: z.boolean(), valor: dinheiro, categoria: texto(40), pergunta: texto(300), resposta: texto(150), midia: Midia }),
});
const Criar = z.strictObject({ modo: z.enum(['individual', 'equipes']), times: z.array(nome).max(6), config: Config.nullable() })
  .refine((s) => s.modo === 'individual' || s.times.length >= 2, 'Informe pelo menos duas equipes.')
  .refine((s) => new Set(s.times.map((t) => t.toLowerCase())).size === s.times.length, 'Há equipes com nome repetido.');

const DoJogador = z.discriminatedUnion('acao', [
  z.strictObject({ acao: z.literal('entrar'), nome, time: id.nullable() }),
  z.strictObject({ acao: z.enum(['sair', 'buzinar']) }),
  z.strictObject({ acao: z.literal('escolher'), ...casa }),
  z.strictObject({ acao: z.literal('apostar'), ...aposta }),
]);
const DoAdm = z.discriminatedUnion('acao', [
  z.strictObject({ acao: z.enum(['abrir', 'marcarVirada']), ...casa }),
  z.strictObject({ acao: z.literal('apostar'), ...aposta }),
  z.strictObject({ acao: z.literal('avancar'), esperado: z.enum(['quadro', 'final', 'fim']), rodada: z.int().min(0).max(2) }),
  z.strictObject({ acao: z.enum(['darVez', 'remover']), id }),
  z.strictObject({ acao: z.literal('julgar'), id, certo: z.boolean() }),
  z.strictObject({ acao: z.literal('buzinaLivre'), livre: z.boolean() }),
  z.strictObject({ acao: z.literal('ajustar'), id, delta: z.int().min(-1000).max(1000) }),
  z.strictObject({ acao: z.enum(['sortearVez', 'liberar', 'revelar', 'fechar', 'cancelar', 'retomar', 'reiniciar']) }),
  z.strictObject({ acao: z.literal('salvarConfig'), config: Config }),
]);

// ---------- Ações ----------
const acoesJogador = {
  entrar: (r, d, eu, token) => {
    if (eu) throw new Http(409, 'Você já está na sala.');
    jogo.entrar(r.sala, d.nome, d.time, token);
  },
  sair: (r, d, eu) => { if (eu) jogo.remover(r.sala, eu.id); },
  buzinar: (r, d, eu) => jogo.buzinar(r.sala, eu),
  escolher: (r, { c, q }, eu) => jogo.abrir(r.sala, c, q, eu),
  apostar: (r, { valor }, eu) => jogo.apostar(r.sala, valor, eu),
};
const acoesAdm = {
  abrir: (r, { c, q }) => jogo.abrir(r.sala, c, q),
  apostar: (r, { valor }) => jogo.apostar(r.sala, valor),
  avancar: (r, { esperado, rodada }) => jogo.avancar(r.sala, esperado, rodada),
  marcarVirada: (r, { c, q }) => jogo.marcarVirada(r.sala, c, q),
  sortearVez: (r) => jogo.sortearVez(r.sala),
  darVez: (r, { id }) => jogo.darVez(r.sala, id),
  remover: (r, { id }) => jogo.remover(r.sala, id),
  buzinaLivre: (r, { livre }) => jogo.definirBuzina(r.sala, livre),
  liberar: (r) => jogo.liberar(r.sala),
  julgar: (r, { id, certo }) => jogo.julgar(r.sala, id, certo),
  ajustar: (r, { id, delta }) => jogo.ajustar(r.sala, id, delta),
  revelar: (r) => jogo.revelar(r.sala),
  fechar: (r) => jogo.fechar(r.sala),
  cancelar: (r) => jogo.cancelar(r.sala),
  retomar: (r) => { r.sala.fim = false; },
  reiniciar: (r) => { r.sala = jogo.reiniciar(r.sala, r.config); },
  salvarConfig: (r, { config }) => {
    jogo.trocarConfig(r.sala, config);
    r.config = config;
  },
};

// ---------- HTTP ----------
class Http extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

// Cada navegador recebe um código aleatório. É ele que diz quem criou a sala e quem é cada jogador, sem senha.
const tokenDe = (req) => req.headers.cookie?.match(/(?:^|;\s*)id=([\w-]{43})(?:;|$)/)?.[1] ?? null;

async function receber(req, tipo, max) {
  if (!req.headers['content-type']?.startsWith(tipo)) throw new Http(415, 'Formato inválido.');
  if (Number(req.headers['content-length']) > max) throw new Http(413, 'Conteúdo grande demais.');
  const partes = [];
  let tamanho = 0;
  for await (const p of req) {
    if ((tamanho += p.length) > max) throw new Http(413, 'Conteúdo grande demais.');
    partes.push(p);
  }
  return Buffer.concat(partes);
}

async function corpo(req, esquema) {
  const bruto = await receber(req, 'application/json', 500_000);
  let dados;
  try { dados = JSON.parse(bruto); } catch { throw new Http(400, 'Formato inválido.'); }
  const r = esquema.safeParse(dados);
  if (!r.success) {
    const i = r.error.issues[0];
    throw new Http(400, i.code === 'custom' || i.code === 'invalid_format' ? i.message : i.code === 'too_big' && i.origin === 'string' ? 'Texto longo demais.' : 'Dados inválidos.');
  }
  return r.data;
}

function salaDe(url) {
  const r = salas.get(url.searchParams.get('sala'));
  if (!r) throw new Http(404, 'Essa sala não existe ou já terminou.');
  return r;
}

const apresenta = (r, token) => !!token && r.donos.includes(token);
const soDono = (r, token) => { if (!apresenta(r, token)) throw new Http(403, 'Só quem apresenta a sala pode fazer isso.'); };

const Assumir = z.strictObject({ codigoAdm: z.string().trim().toUpperCase().regex(/^[A-Z]{6}$/, 'O código de apresentador tem 6 letras.') });

const rotas = {
  // Volta ao comando da sala em qualquer aparelho. Quem já apresentava continua podendo.
  async '/api/assumir'(req, url, token) {
    const { codigoAdm } = await corpo(req, Assumir);
    const r = salaDe(url);
    // ponytail: limite por sala, não por pessoa: 30 erros por minuto contra 191 milhões de códigos.
    if (Date.now() - r.erros.desde > 60_000) r.erros = { n: 0, desde: Date.now() };
    if (r.erros.n >= 30) throw new Http(429, 'Muitas tentativas. Espere um minuto.');
    if (!timingSafeEqual(Buffer.from(codigoAdm), Buffer.from(r.codigoAdm))) {
      r.erros.n++;
      throw new Http(403, 'Código de apresentador errado.');
    }
    if (!apresenta(r, token)) r.donos = [...r.donos, token].slice(-10);
    mudou(r);
  },
  async '/api/criar'(req, url, token) {
    const { modo, times, config } = await corpo(req, Criar);
    if (salas.size >= MAX_SALAS) throw new Http(503, 'Há salas demais abertas. Tente mais tarde.');
    const codigo = novoCodigo();
    const minhas = config ?? INICIAL;
    const r = naMemoria({ codigo, donos: [token], codigoAdm: sortearLetras(6), config: minhas, sala: jogo.novaSala(modo, times, minhas) });
    salas.set(codigo, r);
    mudou(r);
    return { codigo };
  },
  async '/api/jogador'(req, url, token) {
    const d = await corpo(req, DoJogador);
    const r = salaDe(url);
    const eu = r.sala.jogadores.find((j) => j.token === token);
    if (!eu && !['entrar', 'sair'].includes(d.acao)) throw new Http(401, 'Entre na sala primeiro.');
    acoesJogador[d.acao](r, d, eu, token);
    mudou(r);
  },
  async '/api/adm'(req, url, token) {
    const d = await corpo(req, DoAdm);
    const r = salaDe(url);
    soDono(r, token);
    acoesAdm[d.acao](r, d);
    mudou(r);
  },
  async '/api/midia'(req, url, token) {
    soDono(salaDe(url), token);
    const dados = await receber(req, 'application/octet-stream', MAX_ARQUIVO);
    const ext = extensaoDe(dados);
    if (!ext) throw new Http(415, 'Esse formato não funciona. Use PNG, JPG, MP4, WebM, MP3, M4A, OGG ou WAV.');
    const nomeArquivo = `${createHash('sha256').update(dados).digest('hex')}.${ext}`; // mesmo arquivo, mesmo nome: não duplica
    const caminho = join(PASTA_MIDIA, nomeArquivo);
    if (!existsSync(caminho)) {
      const usado = readdirSync(PASTA_MIDIA).reduce((s, n) => s + statSync(join(PASTA_MIDIA, n)).size, 0);
      if (usado + dados.length > MAX_MIDIA) throw new Http(507, 'A pasta "midia" do servidor está cheia. Apague arquivos antigos dela.');
      writeFileSync(caminho, dados);
    }
    return { src: `/midia/${nomeArquivo}`, tipo: { image: 'imagem', video: 'video', audio: 'audio' }[TIPOS_MIDIA[ext].split('/')[0]] };
  },
  async '/api/apagar'(req, url, token) {
    await corpo(req, z.strictObject({}));
    const r = salaDe(url);
    soDono(r, token);
    apagar(r);
  },
};

// ---------- Tempo real ----------
// O navegador pergunta "mudou algo depois da versão v?" e o servidor segura a resposta até mudar (ou 20 s).
// Funciona em qualquer hospedagem e túnel, inclusive os que não aceitam SSE.
function avisar(r) { for (const responder of [...r.espera]) responder(); } // function: a limpeza de salas velhas usa isto ao ligar

function estado(req, res, url, token) {
  const r = salaDe(url);
  const responder = () => {
    clearTimeout(prazo);
    r.espera.delete(responder);
    if (res.writableEnded || res.destroyed) return;
    if (!salas.has(r.codigo)) return json(res, 404, { erro: 'Essa sala terminou.' });
    if (String(r.v) === url.searchParams.get('v')) return res.writeHead(204).end();
    const dono = apresenta(r, token);
    // Tela de apresentação: até para o dono, só o que os convidados podem ver. A resposta nem chega ao navegador.
    if (url.searchParams.has('tela')) return json(res, 200, { v: r.v, ...jogo.visao(r.sala, r.config), dono, proximo: jogo.proximo(r.sala), links: linksDe(req, r.codigo) });
    const adm = dono;
    json(res, 200, { v: r.v, ...jogo.visao(r.sala, r.config, { adm, token }), ...(adm && { codigoAdm: r.codigoAdm, links: linksDe(req, r.codigo) }) });
  };
  let prazo;
  if (String(r.v) !== url.searchParams.get('v')) return responder();
  if (r.espera.size >= 300) throw new Http(503, 'Sala cheia.');
  prazo = setTimeout(responder, 20_000);
  r.espera.add(responder);
  res.on('close', () => { clearTimeout(prazo); r.espera.delete(responder); });
}

const enderecosDaRede = () =>
  Object.entries(networkInterfaces())
    .filter(([placa]) => !/vethernet|virtual|vmware|docker|wsl|loopback/i.test(placa))
    .flatMap(([, ips]) => ips)
    .filter((ip) => ip.family === 'IPv4' && !ip.internal && !/^(169\.254|192\.168\.56)\./.test(ip.address)) // sem rede e VirtualBox
    .map((ip) => ip.address);

// Quem abriu por "localhost" precisa mandar aos convidados o endereço da rede, não o próprio.
function linksDe(req, codigo) {
  const host = req.headers.host ?? '';
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(host);
  const https = req.headers['x-forwarded-proto']?.startsWith('https');
  const rede = local ? enderecosDaRede().map((ip) => `http://${ip}:${PORTA}/${codigo}`) : [];
  return rede.length ? rede : [`${https ? 'https' : 'http'}://${host}/${codigo}`];
}

const json = (res, status, dados) =>
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(dados));

const TIPOS = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', jpg: 'image/jpeg', wav: 'audio/wav', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8' };
const arquivos = new Map(readdirSync(new URL('public/', import.meta.url)).map((n) =>
  [`/${n}`, { tipo: TIPOS[n.split('.').at(-1)], dados: readFileSync(new URL(`public/${n}`, import.meta.url)) }]));

function entregarMidia(req, res, nomeArquivo) {
  const caminho = join(PASTA_MIDIA, nomeArquivo);
  const tamanho = statSync(caminho, { throwIfNoEntry: false })?.size;
  if (!tamanho) throw new Http(404, 'Arquivo não encontrado.');
  const p = pedaco(req.headers.range, tamanho);
  if (p === false) return res.writeHead(416, { 'Content-Range': `bytes */${tamanho}` }).end();
  const [start, end] = p ?? [0, tamanho - 1];
  res.writeHead(p ? 206 : 200, {
    'Content-Type': TIPOS_MIDIA[nomeArquivo.split('.')[1]], 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=31536000, immutable', ...(p && { 'Content-Range': `bytes ${start}-${end}/${tamanho}` }),
  });
  const leitura = createReadStream(caminho, { start, end });
  leitura.on('error', () => res.destroy());
  res.on('close', () => leitura.destroy());
  leitura.pipe(res);
}

createServer(async (req, res) => {
  res.setHeader('Content-Security-Policy', "default-src 'self'; media-src 'self' https://audio-ssl.itunes.apple.com https://video-ssl.itunes.apple.com; connect-src 'self' https://itunes.apple.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    const url = new URL(req.url, 'http://interno');
    const token = tokenDe(req);
    if (req.method === 'POST' && Object.hasOwn(rotas, url.pathname)) {
      if (!token) throw new Http(400, 'Seu navegador está bloqueando cookies. Libere para este site e recarregue.');
      json(res, 200, (await rotas[url.pathname](req, url, token)) ?? {});
    } else if (req.method === 'GET' && url.pathname === '/estado') {
      estado(req, res, url, token);
    } else if (req.method === 'GET' && /^\/midia\/[0-9a-f]{64}\.\w{3,4}$/.test(url.pathname)) {
      entregarMidia(req, res, url.pathname.slice(7));
    } else if (req.method === 'GET') {
      const codigo = url.pathname.slice(1).toUpperCase();
      const pagina = url.pathname === '/' ? '/inicio.html'
        : /^[A-Z]{4}\/TELA$/.test(codigo) ? '/tela.html'
        : /^[A-Z]{4}$/.test(codigo) ? (salas.has(codigo) && apresenta(salas.get(codigo), token) ? '/adm.html' : '/jogador.html')
        : url.pathname;
      const a = arquivos.get(pagina);
      if (!a) throw new Http(404, 'Página não encontrada.');
      if (!token && pagina.endsWith('.html')) {
        const https = req.headers['x-forwarded-proto']?.startsWith('https');
        res.setHeader('Set-Cookie', `id=${randomBytes(32).toString('base64url')}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${https ? '; Secure' : ''}`);
      }
      res.writeHead(200, { 'Content-Type': a.tipo, 'Cache-Control': 'no-cache' }).end(a.dados);
    } else throw new Http(404, 'Página não encontrada.');
  } catch (e) {
    const status = e.status ?? (e instanceof jogo.ErroJogo ? 409 : 500);
    if (status === 500) console.error('Erro interno:', e.stack);
    if (res.headersSent) return res.destroy();
    json(res, status, { erro: status === 500 ? 'Algo deu errado no servidor.' : e.message });
  }
}).listen(PORTA, () => {
  console.log(`Jeoparty no ar!\n\n  Neste computador:   http://localhost:${PORTA}`);
  for (const ip of enderecosDaRede()) console.log(`  No mesmo Wi-Fi:     http://${ip}:${PORTA}`);
  console.log('\nDeixe esta janela aberta durante o jogo. Ctrl+C desliga.');
});
