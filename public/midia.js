// Foto, vídeo e música: mostrar no jogo e preparar no editor.
import { codigo, el } from './comum.js';

const tocador = (m) => {
  const t = el(m.tipo, { src: m.src, controls: true, preload: m.tipo === 'audio' ? 'auto' : 'metadata', playsInline: true });
  t.setAttribute('controlslist', 'nodownload noplaybackrate');
  t.disablePictureInPicture = true;
  const inicio = m.inicio ?? 0;
  t.onloadedmetadata = () => { if (inicio) t.currentTime = inicio; };
  t.onplay = () => { if (t.currentTime < inicio || (m.fim && t.currentTime >= m.fim)) t.currentTime = inicio; };
  t.ontimeupdate = () => { if (m.fim && t.currentTime >= m.fim) t.pause(); };
  return t;
};

// `m` = { tipo, src, sombra?, escondida? }. Escondida: `src` já é a silhueta, o original só chega na revelação.
export function mostrarMidia(m) {
  if (!m) return [];
  const caixa = el('div', { className: 'midia' });
  const falhou = () => caixa.replaceChildren(el('p', { textContent: 'Não deu para abrir a mídia desta pergunta.' }));
  if (m.tipo === 'imagem') {
    const foto = el('img', { src: m.src, alt: m.escondida ? 'Silhueta: quem é?' : 'Foto da pergunta', onerror: falhou });
    if (m.sombra || m.escondida) caixa.classList.add('quem');
    if (m.sombra) {
      foto.className = 'surge';
      caixa.append(el('img', { src: m.sombra, alt: '' }));
    }
    caixa.append(foto);
  } else {
    const t = tocador(m);
    t.onerror = falhou;
    caixa.append(t);
  }
  return caixa;
}
export const pausarTudo = () => document.querySelectorAll('.midia audio, .midia video').forEach((t) => t.pause());

// ---------- Editor ----------
async function subir(blob) {
  if (blob.size > 50_000_000) throw new Error('Esse arquivo passa de 50 MB. Corte o vídeo antes de enviar.');
  const r = await fetch(`/api/midia?sala=${codigo}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: blob })
    .catch(() => { throw new Error('O envio falhou. Confira a conexão.'); });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.erro ?? 'O envio falhou.');
  return d;
}

// Redesenhar no canvas diminui a foto e tira dados escondidos nela, como o local onde foi tirada.
const LADO = 1280;
async function desenhar(blob) {
  const img = await createImageBitmap(blob).catch(() => { throw new Error('Não consegui abrir essa foto. Tente PNG ou JPG.'); });
  const escala = Math.min(1, LADO / Math.max(img.width, img.height));
  const c = el('canvas', { width: Math.max(1, Math.round(img.width * escala)), height: Math.max(1, Math.round(img.height * escala)) });
  c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, c.width, c.height);
  return c;
}
const paraArquivo = (c) => new Promise((ok) => c.toBlob(ok, 'image/webp', 0.85));

// Silhueta: pinta de preto tudo o que não é transparente. É outra imagem, então ninguém "descobre" a original antes da hora.
async function fazerSombra(src) {
  const c = await desenhar(await (await fetch(src)).blob());
  const g = c.getContext('2d');
  const { data } = g.getImageData(0, 0, c.width, c.height);
  let vazios = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 20) vazios++;
  if (vazios < data.length / 4 / 100) throw new Error('Esta foto não tem fundo transparente, então a silhueta viraria um retângulo preto. Remova o fundo (no Paint do Windows 11: Remover plano de fundo), salve em PNG e envie de novo.');
  g.globalCompositeOperation = 'source-in';
  g.fillRect(0, 0, c.width, c.height);
  return (await subir(await paraArquivo(c))).src;
}

// Trechos de 30 s do catálogo da Apple: grátis, sem conta, sem chave e sem anúncio. Limite de uns 20 pedidos por minuto.
const buscar = async (termo, tipo) => {
  const q = new URLSearchParams({ term: termo, country: 'BR', limit: 8, ...(tipo === 'video' ? { media: 'musicVideo', entity: 'musicVideo' } : { media: 'music', entity: 'song' }) });
  const r = await fetch(`https://itunes.apple.com/search?${q}`).catch(() => null);
  if (!r?.ok) throw new Error('A busca não respondeu. Espere um minuto e tente de novo.');
  return (await r.json()).results.filter((x) => x.previewUrl);
};

const SUGESTAO = { imagem: 'Quem é esse?', video: 'O que é esse vídeo?', audio: 'Que música é essa?' };

// Fica dentro de `dono` (o bloco da pergunta) e guarda a escolha em `dono.midia`.
export function editorMidia(dono, aoMudar) {
  const area = el('div', { className: 'ed-midia' });
  const aviso = el('p', { className: 'miudo' });
  aviso.setAttribute('role', 'status');
  const fazer = async (texto, fn) => {
    aviso.textContent = texto;
    try { await fn(); aviso.textContent = ''; } catch (e) { aviso.textContent = e.message; }
  };
  const usar = (m, resposta) => {
    dono.midia = m;
    const p = dono.querySelector('.ed-pergunta');
    const r = dono.querySelector('.ed-resposta');
    if (m && !p.value) p.value = SUGESTAO[m.tipo];
    if (resposta && !r.value) r.value = resposta.slice(0, 150);
    aoMudar();
    pintar();
  };
  const bt = (textContent, onclick, className = '') => el('button', { type: 'button', textContent, onclick, className });

  const comMidia = (m) => {
    const partes = [mostrarMidia({ ...m, sombra: null })];
    if (m.tipo === 'imagem') {
      const marca = el('input', { type: 'checkbox', checked: !!m.sombra, className: 'ed-livre' });
      marca.onchange = async () => {
        if (!marca.checked) return usar({ ...m, sombra: null });
        marca.disabled = true;
        await fazer('Fazendo a silhueta…', async () => usar({ ...m, sombra: await fazerSombra(m.src) }));
        marca.disabled = false;
        marca.checked = !!dono.midia?.sombra;
      };
      partes.push(el('label', { className: 'opcao' }, marca, 'Mostrar só a silhueta até revelar (estilo “Quem é esse Pokémon?”)'));
      if (m.sombra) partes[0] = el('div', { className: 'linha' }, mostrarMidia({ tipo: 'imagem', src: m.sombra, escondida: true }), partes[0]);
    } else {
      const seg = (rotulo, chave) => {
        const i = el('input', { type: 'number', min: 0, max: 36000, step: 'any', value: m[chave] ?? '' });
        i.onchange = () => usar({ ...m, [chave]: i.value === '' ? undefined : i.valueAsNumber });
        return el('label', {}, rotulo, i);
      };
      partes.push(el('div', { className: 'linha' }, seg('Começa no segundo', 'inicio'), seg('Para no segundo', 'fim')));
    }
    return [...partes, bt('Tirar a mídia', () => usar(undefined), 'discreto')];
  };

  const semMidia = () => {
    const arquivo = el('input', { type: 'file', accept: 'image/*,video/*,audio/*', className: 'ed-livre' });
    arquivo.onchange = () => arquivo.files[0] && fazer('Enviando…', async () => {
      const f = arquivo.files[0];
      const d = await subir(f.type.startsWith('image/') ? await paraArquivo(await desenhar(f)) : f);
      usar({ tipo: d.tipo, src: d.src, ...(d.tipo === 'imagem' && { sombra: null }) });
    });
    const termo = el('input', { type: 'search', className: 'ed-livre', placeholder: 'Evidências Chitãozinho', maxLength: 80 });
    const tipo = el('select', { className: 'ed-livre' }, el('option', { value: 'audio', textContent: 'Música' }), el('option', { value: 'video', textContent: 'Clipe' }));
    const achados = el('ul', { className: 'achados' });
    const procurar = () => termo.value.trim() && fazer('Procurando…', async () => {
      const lista = await buscar(termo.value.trim(), tipo.value);
      if (!lista.length) throw new Error('Não achei nada. Tente o nome da música com o do artista.');
      const qual = tipo.value;
      achados.replaceChildren(...lista.map((x) => {
        const nome = `${x.trackName} (${x.artistName})`;
        return el('li', {}, el('span', { textContent: nome }), mostrarMidia({ tipo: qual, src: x.previewUrl }), bt('Usar', () => usar({ tipo: qual, src: x.previewUrl }, nome)));
      }));
    });
    termo.onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); procurar(); } };
    return [el('details', {}, el('summary', { textContent: 'Adicionar foto, vídeo ou música' }),
      el('label', {}, 'Do seu aparelho (até 50 MB)', arquivo),
      el('div', { className: 'linha' }, el('label', {}, 'Ou busque um trecho de 30 segundos', termo), tipo, bt('Buscar', procurar)),
      achados)];
  };
  const pintar = () => area.replaceChildren(...(dono.midia ? comMidia(dono.midia) : semMidia()), aviso);
  pintar();
  return area;
}
