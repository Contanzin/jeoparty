import { $, enviar, minhaSala, minhasPerguntas } from './comum.js';

$('#entrar').addEventListener('submit', (ev) => {
  ev.preventDefault();
  location.href = `/${$('#codigo').value.toUpperCase()}`;
});

$('#criar').addEventListener('change', () => { $('#campoTimes').hidden = $('#criar').modo.value !== 'equipes'; });
$('#criar').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  $('#erro').textContent = '';
  const modo = ev.target.modo.value;
  const times = modo === 'equipes' ? ev.target.times.value.split('\n').map((t) => t.trim()).filter(Boolean) : [];
  try {
    const { codigo } = await enviar('criar', { modo, times, config: minhasPerguntas.ler() });
    location.href = `/${codigo}`;
  } catch (e) { $('#erro').textContent = e.message; }
});

// Voltar a apresentar: pelo botão, neste navegador, ou com o código de apresentador, em qualquer aparelho.
const assumir = async (sala, codigoAdm) => {
  $('#erro').textContent = '';
  try {
    await enviar('assumir', { codigoAdm }, sala);
    location.href = `/${sala}`;
  } catch (e) { $('#erro').textContent = e.message; $('#erro').scrollIntoView({ block: 'center' }); }
};
$('#assumir').addEventListener('submit', (ev) => {
  ev.preventDefault();
  assumir($('#sala').value.toUpperCase(), $('#codigo-adm').value);
});
const pedida = new URLSearchParams(location.search).get('apresentar');
if (pedida) { $('#retomar').open = true; $('#sala').value = pedida; }

const ultima = minhaSala.ler();
if (ultima) {
  $('#voltar').textContent = `Voltar para a sua sala ${ultima.codigo}`;
  $('#voltar').onclick = () => assumir(ultima.codigo, ultima.codigoAdm);
  fetch(`/estado?sala=${ultima.codigo}&v=`).then((r) => { if (r.status === 404) minhaSala.guardar(null); else $('#voltar').hidden = false; }).catch(() => {});
}
// O "voltar" do celular pode trazer esta tela da memória, sem o botão da sala.
addEventListener('pageshow', (ev) => { if (ev.persisted) location.reload(); });
