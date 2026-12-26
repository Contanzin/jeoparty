import { $, enviar, minhasPerguntas } from './comum.js';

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
