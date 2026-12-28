'use strict';
const $ = id => document.getElementById(id);
const STORE = 'one-sentence-v1';
const GAPS = [1, 3, 7, 14, 30, 60]; // 외웠음을 누를 때마다 다음 복습까지의 일수
const MINE = '내 문장';

const blank = () => ({ prog: {}, custom: [], log: {}, perDay: 5, auto: true, known: 0 });
let db = blank();
try { db = { ...db, ...JSON.parse(localStorage.getItem(STORE)) }; } catch { /* 저장된 기록 없음 */ }
const save = () => localStorage.setItem(STORE, JSON.stringify(db));

let base = [], queue = [], current = null, queueDay = '';

const day = (add = 0) => {
  const d = new Date(); d.setDate(d.getDate() + add);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const keyOf = en => en.toLowerCase().replace(/’/g, "'").replace(/[^a-z0-9']+/g, ' ').trim();
const todayLog = () => db.log[day()] || (db.log[day()] = { n: 0, fresh: 0, extra: 0 });

function parse(text) {
  const out = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^\uFEFF/, '').trim();
    if (!line || line.startsWith('#')) continue;
    const p = line.split('|').map(s => s.trim());
    const [cat, ko, en, tip = ''] = p.length === 2 ? [MINE, ...p] : p;
    if (ko && en && keyOf(en)) out.push({ cat: cat || MINE, ko, en, tip, key: keyOf(en) });
  }
  return out;
}
function all() {
  const seen = new Set();
  return [...db.custom.map(s => ({ ...s, mine: true })), ...base].filter(s => !seen.has(s.key) && seen.add(s.key));
}

function toast(msg) {
  $('toast').textContent = msg; $('toast').classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').classList.remove('on'), 2800);
}
function speak(text, rate = 0.95) {
  if (!('speechSynthesis' in window)) return toast('이 브라우저는 음성을 지원하지 않습니다');
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US'; u.rate = rate;
  const v = speechSynthesis.getVoices().find(v => /^en[-_]US/i.test(v.lang));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}

/* 학습 */
function buildQueue() {
  queueDay = day();
  const list = all(), log = todayLog();
  const due = list.filter(s => db.prog[s.key] && db.prog[s.key].due <= queueDay);
  const fresh = list.filter(s => !db.prog[s.key]).slice(0, Math.max(0, db.perDay + log.extra - log.fresh));
  queue = [...due, ...fresh];
  next();
}
function next() {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  current = queue[0] || null;
  for (const id of ['card', 'grade']) $(id).hidden = !current;
  $('done').hidden = !!current;
  $('left').textContent = current ? `${queue.length}개 남음` : '';
  if (!current) {
    const fresh = all().filter(s => !db.prog[s.key]).length;
    $('doneTitle').textContent = '오늘 분량을 마쳤어요';
    $('doneText').textContent = fresh ? `아직 안 본 문장이 ${fresh}개 있습니다.` : '모든 문장을 한 번씩 봤습니다. 복습할 날이 되면 다시 나옵니다.';
    $('more').hidden = !fresh;
    return;
  }
  $('cat').textContent = current.cat + (db.prog[current.key] ? ' · 복습' : ' · 새 문장');
  $('ko').textContent = current.ko; $('en').textContent = current.en; $('tip').textContent = current.tip || '';
  setOpen(false);
}
function setOpen(open) {
  for (const id of ['answer', 'sound', 'again', 'know']) $(id).hidden = !open;
  $('hint').hidden = $('reveal').hidden = open;
}
function reveal() {
  if (!current || !$('answer').hidden) return;
  setOpen(true);
  if (db.auto) speak(current.en);
}
function grade(ok) {
  if (!current) return;
  const s = queue.shift(), old = db.prog[s.key], log = todayLog();
  if (!old) log.fresh++;
  log.n++;
  const step = ok ? Math.min((old ? old.step : 0) + 1, GAPS.length) : 0;
  db.prog[s.key] = { step, due: ok ? day(GAPS[step - 1]) : day() };
  if (!ok) queue.splice(3, 0, s); // 세 문장 뒤에 다시 나옴
  save();
  if (queueDay !== day()) buildQueue(); else next();
}
$('front').onclick = $('reveal').onclick = reveal;
$('front').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); reveal(); } };
$('again').onclick = () => grade(false);
$('know').onclick = () => grade(true);
$('play').onclick = () => speak(current.en);
$('slow').onclick = () => speak(current.en, 0.6);
$('more').onclick = () => {
  const log = todayLog();
  log.extra = Math.max(0, log.fresh - db.perDay) + db.perDay; save(); buildQueue();
};

/* 목록 */
function drawList() {
  const list = all(), cats = [...new Set(list.map(s => s.cat))], chosen = $('filter').value;
  $('filter').replaceChildren(new Option('전체 분류', ''), ...cats.map(c => new Option(c, c)));
  $('filter').value = cats.includes(chosen) ? chosen : '';
  const q = $('q').value.trim().toLowerCase(), cat = $('filter').value;
  const show = list.filter(s => (!cat || s.cat === cat) && (!q || (s.ko + ' ' + s.en).toLowerCase().includes(q)));
  $('count').textContent = `${show.length}개`;
  $('items').replaceChildren(...show.map(s => {
    const li = document.createElement('li'), box = document.createElement('div');
    const en = document.createElement('b'), ko = document.createElement('small');
    const p = db.prog[s.key];
    en.textContent = s.en; en.lang = 'en';
    ko.textContent = s.ko + (p && p.step ? ' · 외움' : p ? ' · 연습 중' : '');
    box.append(en, ko); li.append(box);
    const btn = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.onclick = fn; li.append(b); };
    btn('듣기', () => speak(s.en));
    if (s.mine) btn('삭제', () => {
      if (!confirm(`"${s.en}" 문장을 삭제할까요?`)) return;
      db.custom = db.custom.filter(c => c.key !== s.key);
      if (!base.some(b => b.key === s.key)) delete db.prog[s.key];
      save(); buildQueue(); drawList();
    });
    return li;
  }));
  if (!show.length) { const li = document.createElement('li'); li.textContent = '찾는 문장이 없습니다.'; $('items').append(li); }
}
$('q').oninput = $('filter').onchange = drawList;

/* 추가 */
function addAll(list) {
  const have = new Set(all().map(s => s.key));
  const fresh = list.filter(s => !have.has(s.key) && have.add(s.key));
  db.custom = [...fresh, ...db.custom]; save(); buildQueue();
  const dup = list.length - fresh.length;
  toast(`${fresh.length}개 추가했습니다` + (dup ? ` (이미 있는 문장 ${dup}개 제외)` : ''));
}
$('one').onsubmit = e => {
  e.preventDefault();
  const ko = $('aKo').value.trim(), en = $('aEn').value.trim(), key = keyOf(en);
  if (!ko || !key) return toast('한국어와 영어를 모두 입력하세요');
  addAll([{ cat: MINE, ko, en, tip: $('aTip').value.trim(), key }]);
  e.target.reset();
};
$('bulk').onsubmit = e => {
  e.preventDefault();
  const list = parse($('aBulk').value);
  if (!list.length) return toast('"한국어 | English" 형식으로 입력하세요');
  addAll(list); e.target.reset();
};

/* 기록 */
function drawStats() {
  let streak = 0, i = db.log[day()]?.n ? 0 : -1;
  while (db.log[day(i)]?.n) { streak++; i--; }
  const list = all();
  $('streak').textContent = `${streak}일`;
  $('known').textContent = `${list.filter(s => db.prog[s.key]?.step).length} / ${list.length}`;
  $('today').textContent = `${db.log[day()]?.n || 0}번`;
  $('perDay').value = db.perDay; $('auto').checked = db.auto;
}
$('perDay').onchange = e => { db.perDay = +e.target.value; save(); buildQueue(); };
$('auto').onchange = e => { db.auto = e.target.checked; save(); };
$('refresh').onclick = () => load(true);
$('export').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(db)], { type: 'application/json' }));
  a.download = `한문장-백업-${day()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
};
$('import').onclick = () => $('file').click();
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!d.prog || !d.log || !Array.isArray(d.custom)) throw 0;
    if (!confirm('지금 폰에 있는 기록을 백업 내용으로 바꿀까요?')) return;
    db = { ...blank(), ...d }; save(); buildQueue(); drawStats(); toast('백업을 불러왔습니다');
  } catch { toast('이 앱의 백업 파일이 아닙니다'); }
};

/* 화면 전환 */
for (const b of document.querySelectorAll('nav button')) b.onclick = () => {
  for (const o of document.querySelectorAll('nav button')) {
    o === b ? o.setAttribute('aria-current', 'page') : o.removeAttribute('aria-current'); $(o.dataset.tab).hidden = o !== b;
  }
  if (b.dataset.tab === 'list') drawList();
  if (b.dataset.tab === 'stats') drawStats();
  scrollTo(0, 0);
};

/* 문장 파일 읽기 */
async function load(manual) {
  try {
    const r = await fetch('sentences.txt', { cache: 'no-cache' });
    if (!r.ok) throw 0;
    const list = parse(await r.text());
    if (!list.length) throw 0;
    base = list;
    const more = list.length - db.known;
    if (db.known && more > 0) toast(`새 문장 ${more}개가 들어왔습니다`);
    else if (manual) toast(r.headers.get('x-offline') ? '인터넷에 연결되지 않았습니다' : '이미 최신입니다');
    db.known = list.length; save();
  } catch { toast('문장을 불러오지 못했습니다. 인터넷 연결을 확인하세요'); }
  buildQueue();
  if (manual) drawStats();
}
load();
document.addEventListener('visibilitychange', () => { if (!document.hidden && queueDay && queueDay !== day()) load(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
navigator.storage?.persist?.();
