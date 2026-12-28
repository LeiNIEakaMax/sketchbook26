import { RATE, LEAD, bell, background, backgroundSample, buildSession, clip, tidyVoice } from './sound.js';
import { loadSetup, saveSetup, getVoice, putVoice, deleteVoice } from './store.js';

const $ = (id) => document.getElementById(id);
const MAX_MINUTES = 60;
const MAX_WORDS = 45; // seconds of recording per mark, so words end before the next mark
// ?minute=3 makes every minute last 3 seconds, to hear a whole sit quickly.
const MINUTE = Math.min(60, Math.max(1, Number(new URLSearchParams(location.search).get('minute')) || 60));

const player = $('player');
const preview = $('preview');
const voices = new Map(); // mark id → Float32Array

/* ---------- setup ---------- */

const DEFAULTS = {
  marks: [0, 5, 10, 15, 18, 20].map((minute) => ({ id: 'm' + minute, minute, text: '' })),
  bell: 'bowl', bellVolume: 60, background: 'none', backgroundVolume: 40, awake: true,
};
const setup = { ...structuredClone(DEFAULTS), ...loadSetup() };
const save = () => saveSetup(setup);

const notice = (text = '') => { $('notice').textContent = text; };
const newId = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const seconds = (n) => `${Math.max(1, Math.round(n))} s`;
const lastMark = () => setup.marks[setup.marks.length - 1];

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function renderMarks() {
  setup.marks.sort((a, b) => a.minute - b.minute);
  $('marks').replaceChildren(...setup.marks.map(markRow));
  $('addMark').disabled = lastMark().minute >= MAX_MINUTES;
  renderSummary();
}

function renderSummary() {
  const between = setup.marks.length - 2;
  $('summary').textContent = `${lastMark().minute} minutes, ` +
    (between ? `${between} ${between === 1 ? 'bell' : 'bells'} along the way` : 'no bells along the way');
}

function markRow(mark) {
  const isStart = mark.minute === 0;
  const isEnd = mark === lastMark();
  const name = isStart ? 'Start' : `Minute ${mark.minute}`;
  const when = el('div', { className: 'when' });

  if (isStart) {
    when.append(el('span', { className: 'fixed', textContent: 'Start' }));
  } else {
    const input = el('input', { className: 'minute', type: 'number', inputMode: 'numeric', min: 1, max: MAX_MINUTES, value: mark.minute });
    input.setAttribute('aria-label', 'Minute');
    input.onfocus = () => input.select();
    input.onchange = () => moveMark(mark, Math.round(Number(input.value)) || mark.minute, 0, '.minute');
    const step = (by, label) => {
      const b = el('button', { className: 'step', textContent: by < 0 ? '−' : '+', onclick: () => moveMark(mark, mark.minute + by, by, by < 0 ? '.less' : '.more') });
      b.classList.add(by < 0 ? 'less' : 'more');
      b.setAttribute('aria-label', label);
      return b;
    };
    when.append(step(-1, 'One minute earlier'), input, step(1, 'One minute later'),
      el('span', { className: 'unit', textContent: isEnd ? 'min, end' : 'min' }));
    if (setup.marks.length > 2) {
      const remove = el('button', { className: 'remove', textContent: 'Remove', onclick: () => removeMark(mark) });
      remove.setAttribute('aria-label', `Remove ${name}`);
      when.append(remove);
    }
  }

  const text = el('input', { className: 'text', type: 'text', maxLength: 80, value: mark.text, placeholder: isEnd ? 'Closing words (optional)' : 'What to do (optional)' });
  text.setAttribute('aria-label', `Words shown at ${name}`);
  text.oninput = () => { mark.text = text.value; save(); };

  const rec = el('button', { className: 'btn rec', textContent: voices.has(mark.id) ? 'Re-record' : 'Record' });
  rec.setAttribute('aria-label', `${rec.textContent} words for ${name}`);
  rec.onclick = () => toggleRecording(mark, rec);

  const row = el('li', { className: 'mark' }, when, el('div', { className: 'words' }, text, rec));
  row.dataset.id = mark.id;

  const voice = voices.get(mark.id);
  if (voice) {
    row.append(el('div', { className: 'voice' },
      el('span', { textContent: `Your words, ${seconds(voice.length / RATE)}` }),
      el('button', { className: 'btn', textContent: 'Play', onclick: () => hear(clip(voice)) }),
      el('button', { className: 'btn', textContent: 'Delete', onclick: () => dropVoice(mark) })));
  }
  return row;
}

// Two marks can't share a minute: stepping hops over a neighbour, typing takes the nearest free one.
function moveMark(mark, minute, direction, focus) {
  const taken = new Set(setup.marks.filter((m) => m !== mark).map((m) => m.minute));
  const free = (m) => m >= 1 && m <= MAX_MINUTES && !taken.has(m);
  let to = Math.min(MAX_MINUTES, Math.max(1, minute));
  if (direction) {
    while (to >= 1 && to <= MAX_MINUTES && !free(to)) to += direction;
  } else {
    for (let d = 0; !free(to) && d <= MAX_MINUTES; d++) to = free(minute + d) ? minute + d : free(minute - d) ? minute - d : to;
  }
  if (free(to)) mark.minute = to;
  save();
  renderMarks();
  document.querySelector(`[data-id="${mark.id}"] ${focus}`)?.focus();
}

function removeMark(mark) {
  if (recording) return;
  setup.marks = setup.marks.filter((m) => m !== mark);
  voices.delete(mark.id);
  deleteVoice(mark.id).catch(() => {});
  save();
  renderMarks();
}

$('addMark').onclick = () => {
  if (recording) return;
  const mark = { id: newId(), minute: Math.min(MAX_MINUTES, lastMark().minute + 5), text: '' };
  setup.marks.push(mark);
  save();
  renderMarks();
  document.querySelector(`[data-id="${mark.id}"] .minute`).focus();
};

/* ---------- previews and sound choices ---------- */

const urls = new Map();
function setSource(audio, blob) {
  if (urls.has(audio)) URL.revokeObjectURL(urls.get(audio));
  urls.set(audio, URL.createObjectURL(blob));
  audio.src = urls.get(audio);
}
function hear(blob) {
  if (recording) return;
  setSource(preview, blob);
  preview.play().catch(() => {});
}

const bellGain = () => (setup.bellVolume / 100) ** 1.5;
const backgroundGain = () => (setup.backgroundVolume / 100) ** 1.5;
const hearBell = () => hear(clip(bell(setup.bell), bellGain()));
const hearBackground = () => {
  if (setup.background === 'none') preview.pause();
  else hear(backgroundSample(setup.background, backgroundGain()));
};

function choice(id, onPick) {
  const buttons = [...$(id).querySelectorAll('button')];
  const show = () => {
    buttons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.value === setup[id]));
    $('bgVolumeRow').hidden = setup.background === 'none';
  };
  buttons.forEach((b) => { b.onclick = () => { setup[id] = b.dataset.value; save(); show(); onPick(); }; });
  show();
}
choice('bell', hearBell);
choice('background', hearBackground);

for (const [id, play] of [['bellVolume', hearBell], ['backgroundVolume', hearBackground]]) {
  $(id).value = setup[id];
  $(id).onchange = () => { setup[id] = Number($(id).value); save(); play(); };
}

const showAwake = () => $('awake').setAttribute('aria-checked', setup.awake);
$('awake').onclick = () => { setup.awake = !setup.awake; save(); showAwake(); };
showAwake();

/* ---------- recording ---------- */

let recording = null;

// iOS: "playback" ignores the silent switch, "play-and-record" opens the mic.
const audioMode = (type) => { if (navigator.audioSession) navigator.audioSession.type = type; };

async function toggleRecording(mark, button) {
  if (recording) {
    if (recording.mark === mark) recording.stop();
    return;
  }
  notice();
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    notice('Recording needs a secure page. Open the timer on the insider site (https) or on localhost to record.');
    return;
  }
  preview.pause();
  recording = { mark, stop() {} };
  $('start').disabled = true;
  button.textContent = 'Opening…';
  let stream;
  try {
    audioMode('play-and-record');
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream);
    const chunks = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const done = new Promise((resolve, reject) => { recorder.onstop = resolve; recorder.onerror = (e) => reject(e.error); });
    recorder.start();
    const began = performance.now();
    recording.stop = () => { if (recorder.state !== 'inactive') recorder.stop(); };
    button.classList.add('on');
    const tick = () => {
      const s = Math.floor((performance.now() - began) / 1000);
      button.textContent = `Stop 0:${String(s).padStart(2, '0')}`;
      if (s >= MAX_WORDS) recording?.stop();
    };
    tick();
    recording.timer = setInterval(tick, 250);
    await done;
    const voice = tidyVoice(await decode(await new Blob(chunks, { type: recorder.mimeType }).arrayBuffer()));
    if (!voice) {
      notice('That recording was silent. Check the microphone and record again.');
    } else {
      voices.set(mark.id, voice);
      await putVoice(mark.id, voice).catch(() => notice('Recorded, but this browser won’t keep it after you close the page.'));
    }
  } catch (err) {
    notice(err.name === 'NotAllowedError'
      ? 'The microphone is blocked. Allow it for this site in your browser settings, then record again.'
      : 'The recording didn’t work. Check that a microphone is available and record again.');
  } finally {
    clearInterval(recording.timer);
    stream?.getTracks().forEach((t) => t.stop());
    audioMode('playback');
    recording = null;
    $('start').disabled = false;
    renderMarks();
  }
}

async function decode(buffer) {
  const audio = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(buffer);
  const out = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const data = audio.getChannelData(c);
    for (let i = 0; i < out.length; i++) out[i] += data[i] / audio.numberOfChannels;
  }
  return out;
}

function dropVoice(mark) {
  if (recording) return;
  preview.pause();
  voices.delete(mark.id);
  deleteVoice(mark.id).catch(() => {});
  renderMarks();
}

/* ---------- the sit ---------- */

const sit = $('sit');
let session = null;
let wakeLock = null;

$('start').onclick = () => {
  if (recording) return;
  preview.pause();
  notice();
  const cues = setup.marks.map((m) => ({ at: m.minute * MINUTE, minute: m.minute, text: m.text.trim(), voice: voices.get(m.id) || null }));
  session = { cues, end: cues[cues.length - 1].at, rung: -1 };
  // Built and started inside the tap, which is what lets a phone play sound.
  setSource(player, buildSession({
    cues, bellKind: setup.bell, bellGain: bellGain(),
    backgroundKind: setup.background, backgroundGain: backgroundGain(),
  }));
  audioMode('playback');
  player.play().catch(() => {
    if (!session) return;
    leave();
    notice('The sound couldn’t start. Tap Start sitting again.');
  });

  renderTicks();
  document.body.classList.add('sitting');
  sit.hidden = false;
  wake();
  holdScreen();
  lockScreenControls();
  requestAnimationFrame(draw);
};

function renderTicks() {
  const { cues, end } = session;
  const height = innerHeight - 200;
  $('ticks').replaceChildren(...cues.map((cue, i) => {
    const li = el('li', {}, el('span', { className: 'm', textContent: cue.minute }), el('span', { className: 'w', textContent: cue.text }));
    li.style.top = (cue.at / end) * 100 + '%';
    const room = Math.min(...[cues[i - 1], cues[i + 1]].filter(Boolean).map((c) => Math.abs(c.at - cue.at)));
    li.classList.toggle('tight', (room / end) * height < 24);
    return li;
  }));
}

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// The file's own position is the clock, so what you see can't drift from what you hear.
function draw() {
  if (!session) return;
  const { cues, end } = session;
  const raw = player.currentTime - LEAD;
  const t = Math.min(end, Math.max(0, raw));
  $('line').style.transform = `translateY(${(t / end) * 100}%)`;
  $('clock').textContent = mmss((t / MINUTE) * 60);

  let at = -1;
  cues.forEach((c, i) => { if (raw >= c.at) at = i; });
  if (at !== session.rung) {
    session.rung = at;
    [...$('ticks').children].forEach((li, i) => li.classList.toggle('past', i < at));
  }
  const since = at < 0 ? Infinity : raw - cues[at].at;
  $('line').classList.toggle('ring', since < 3);
  // A mark's words stay lit for a while, then dim with the rest.
  const lit = Math.max(20, cues[at]?.voice ? cues[at].voice.length / RATE + 8 : 0);
  [...$('ticks').children].forEach((li, i) => li.classList.toggle('now', i === at && since < lit));
  requestAnimationFrame(draw);
}

let quietTimer;
function wake() {
  sit.classList.remove('quiet');
  clearTimeout(quietTimer);
  quietTimer = setTimeout(() => { if (!player.paused) sit.classList.add('quiet'); }, 5000);
}
for (const type of ['pointerdown', 'pointermove', 'focusin']) sit.addEventListener(type, wake);

$('pause').onclick = () => (player.paused ? player.play() : player.pause());
$('finish').onclick = () => leave();
player.onplay = player.onpause = () => {
  $('pause').textContent = player.paused ? 'Resume' : 'Pause';
  if (session) wake();
};
player.onended = () => leave('Sit complete.');
player.onerror = () => { if (session) { leave(); notice('The sound stopped unexpectedly. Start the sit again.'); } };

document.addEventListener('keydown', (e) => {
  if (!session) return;
  wake();
  if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('pause').click(); }
  if (e.code === 'Escape') leave();
});

function leave(message = '') {
  session = null;
  clearTimeout(quietTimer);
  player.pause();
  wakeLock?.release().catch(() => {});
  wakeLock = null;
  sit.hidden = true;
  document.body.classList.remove('sitting');
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'none';
  notice(message);
}

async function holdScreen() {
  if (!setup.awake || !session || !navigator.wakeLock) return;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (session) wakeLock = lock; else lock.release();
  } catch { /* low battery can refuse it; the sound carries on with the screen locked */ }
}
// The browser drops the lock whenever the page is hidden.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') holdScreen(); });

function lockScreenControls() {
  if (!('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({ title: `${lastMark().minute} minute sit`, artist: 'Meditation timer' });
  navigator.mediaSession.setActionHandler('play', () => player.play());
  navigator.mediaSession.setActionHandler('pause', () => player.pause());
}

/* ---------- open ---------- */

audioMode('playback');
renderMarks();
$('start').disabled = true;
Promise.all(setup.marks.map(async (m) => {
  const voice = await getVoice(m.id).catch(() => null);
  if (voice) voices.set(m.id, voice);
})).then(() => {
  renderMarks();
  $('start').disabled = false;
  // Prepare the chosen sounds now so Start responds at once.
  setTimeout(() => { bell(setup.bell); background(setup.background); }, 50);
});
