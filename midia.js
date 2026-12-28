// Descobre o tipo do arquivo pelo conteúdo, nunca pelo nome que veio do navegador.
export const TIPOS_MIDIA = {
  png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
  mp4: 'video/mp4', webm: 'video/webm',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', wav: 'audio/wav',
};

export function extensaoDe(b) {
  const letras = (i, n) => b.toString('latin1', i, i + n);
  if (letras(0, 4) === '\x89PNG') return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (letras(0, 4) === 'GIF8') return 'gif';
  if (letras(0, 4) === 'RIFF') return { WEBP: 'webp', WAVE: 'wav' }[letras(8, 4)] ?? null;
  if (letras(0, 4) === 'OggS') return 'ogg';
  if (letras(0, 4) === '\x1aE\xdf\xa3') return 'webm';
  if (letras(4, 4) === 'ftyp') return /^(hei|hev|mif|msf|avi)/.test(letras(8, 4)) ? null : letras(8, 3) === 'M4A' ? 'm4a' : 'mp4';
  if (letras(0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe6) === 0xe2)) return 'mp3';
  return null;
}

// "bytes=0-99" → [0, 99]. O iPhone só toca vídeo e áudio de servidor que entrega pedaços.
export function pedaco(cabecalho, tamanho) {
  const [, de, ate] = /^bytes=(\d*)-(\d*)$/.exec(cabecalho ?? '') ?? [];
  if (!de && !ate) return null;
  const inicio = de ? Number(de) : Math.max(0, tamanho - Number(ate));
  const fim = de && ate ? Math.min(Number(ate), tamanho - 1) : tamanho - 1;
  return inicio <= fim ? [inicio, fim] : false;
}
