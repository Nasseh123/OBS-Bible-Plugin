const socket = io();
window._socket = socket;

// --- State ---
let currentVersion = null;
let secondaryVersion = null;
let currentBook = null;
let currentChapter = null;
let currentStartVerse = null;
let currentEndVerse = null;
let currentStyle = 'gradient';
let currentAnimation = 'fade';
let isVisible = false;
let currentVerseData = null;
let secondaryVerseData = null;
let availableVersions = [];
let bookList = [];
let chapterList = [];
let verseCount = 0;
let pins = [];
let history = [];

// --- DOM Elements ---
const versionSwitcher = document.getElementById('version-switcher');
const btnToggle = document.getElementById('btn-toggle');
const searchInput = document.getElementById('search-input');
const searchSuggestions = document.getElementById('search-suggestions');
const selectBook = document.getElementById('select-book');
const selectChapter = document.getElementById('select-chapter');
const selectVerseStart = document.getElementById('select-verse-start');
const selectVerseEnd = document.getElementById('select-verse-end');
const previewRef = document.getElementById('preview-ref');
const previewText = document.getElementById('preview-text');
const previewSecondary = document.getElementById('preview-secondary');
const selectSecondaryVersion = document.getElementById('select-secondary-version');

// --- Tab Switching ---
function switchTab(tabName) {
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tabName));
  document.querySelectorAll('.tab-content').forEach(tc => tc.classList.toggle('active', tc.id === 'tab-' + tabName));
  if (tabName === 'songs') loadSongsList();
}

// --- Init ---
socket.emit('register-controller');

socket.on('state-sync', (state) => {
  if (state.style) { currentStyle = state.style; updateStyleButtons(); }
  if (state.animation) { currentAnimation = state.animation; updateAnimButtons(); }
  isVisible = state.visible;
  updateToggleButton();
  if (state.verse) {
    currentVersion = state.verse.version;
    currentBook = state.verse.book;
    currentChapter = state.verse.chapter;
    currentStartVerse = state.verse.startVerse;
    currentEndVerse = state.verse.endVerse;
    currentVerseData = state.verse;
  }
});

async function init() {
  const res = await fetch('/api/versions');
  availableVersions = await res.json();
  renderVersionButtons();
  populateSecondaryVersionSelect();
  if (availableVersions.length > 0 && !currentVersion) {
    selectVersion(availableVersions[0]);
  } else if (currentVersion) {
    selectVersion(currentVersion);
  }
  loadPinsData();
  updateToggleButton();
}

// --- Version Switcher ---
function renderVersionButtons() {
  versionSwitcher.innerHTML = '';
  for (const v of availableVersions) {
    const btn = document.createElement('button');
    btn.className = 'btn-version' + (v === currentVersion ? ' active' : '');
    btn.textContent = v;
    btn.onclick = () => selectVersion(v);
    versionSwitcher.appendChild(btn);
  }
}

function populateSecondaryVersionSelect() {
  selectSecondaryVersion.innerHTML = '<option value="">+ Secondary Version</option>';
  for (const v of availableVersions) {
    const opt = document.createElement('option');
    opt.value = v;
    opt.textContent = v;
    selectSecondaryVersion.appendChild(opt);
  }
}

async function selectVersion(version) {
  currentVersion = version;
  renderVersionButtons();
  const res = await fetch('/api/books?version=' + encodeURIComponent(version));
  bookList = await res.json();
  populateBookSelect();
  if (currentBook) {
    selectBook.value = currentBook;
    await onBookChange();
  }
}

function onSecondaryVersionChange() {
  secondaryVersion = selectSecondaryVersion.value || null;
  fetchAndPreview();
}

// --- Book/Chapter/Verse Selectors ---
function populateBookSelect() {
  selectBook.innerHTML = '<option value="">Book</option>';
  for (const b of bookList) {
    const opt = document.createElement('option');
    opt.value = b.name;
    opt.textContent = b.name;
    selectBook.appendChild(opt);
  }
}

async function onBookChange() {
  const book = selectBook.value;
  if (!book) return;
  currentBook = book;
  const res = await fetch('/api/chapters?version=' + encodeURIComponent(currentVersion) + '&book=' + encodeURIComponent(book));
  chapterList = await res.json();
  selectChapter.innerHTML = '<option value="">Ch</option>';
  for (const c of chapterList) {
    const opt = document.createElement('option');
    opt.value = c.chapter;
    opt.textContent = c.chapter;
    selectChapter.appendChild(opt);
  }
  selectVerseStart.innerHTML = '<option value="">V</option>';
  selectVerseEnd.innerHTML = '<option value="">V</option>';
  if (currentChapter) {
    selectChapter.value = currentChapter;
    await onChapterChange();
  }
}

async function onChapterChange() {
  const chapter = parseInt(selectChapter.value);
  if (!chapter) return;
  currentChapter = chapter;
  const chData = chapterList.find(c => c.chapter === chapter);
  verseCount = chData ? chData.verseCount : 0;
  selectVerseStart.innerHTML = '<option value="">V</option>';
  selectVerseEnd.innerHTML = '<option value="">V</option>';
  for (let i = 1; i <= verseCount; i++) {
    const opt1 = document.createElement('option');
    opt1.value = i; opt1.textContent = i;
    selectVerseStart.appendChild(opt1);
    const opt2 = document.createElement('option');
    opt2.value = i; opt2.textContent = i;
    selectVerseEnd.appendChild(opt2);
  }
  if (currentStartVerse) {
    selectVerseStart.value = currentStartVerse;
    selectVerseEnd.value = currentEndVerse || currentStartVerse;
    await onVerseChange();
  }
}

async function onVerseChange() {
  const start = parseInt(selectVerseStart.value);
  if (!start) return;
  currentStartVerse = start;
  currentEndVerse = parseInt(selectVerseEnd.value) || start;
  if (currentEndVerse < currentStartVerse) {
    currentEndVerse = currentStartVerse;
    selectVerseEnd.value = currentEndVerse;
  }
  await fetchAndPreview();
}

async function fetchAndPreview() {
  if (!currentVersion || !currentBook || !currentChapter || !currentStartVerse) return;
  try {
    const url = '/api/verses?version=' + encodeURIComponent(currentVersion) + '&book=' + encodeURIComponent(currentBook) + '&chapter=' + currentChapter + '&startVerse=' + currentStartVerse + '&endVerse=' + currentEndVerse;
    const res = await fetch(url);
    if (!res.ok) {
      previewRef.textContent = 'Verse not found';
      previewText.textContent = '';
      previewText.className = 'preview-text preview-error';
      previewSecondary.textContent = '';
      return;
    }
    const data = await res.json();
    currentVerseData = data;
    const rangeStr = data.startVerse === data.endVerse ? '' + data.startVerse : data.startVerse + '-' + data.endVerse;
    previewRef.textContent = data.book + ' ' + data.chapter + ':' + rangeStr + ' \u2014 ' + data.version;
    previewText.className = 'preview-text';
    if (data.verses.length > 1) {
      previewText.innerHTML = data.verses.map(v =>
        '<sup style="color:rgba(255,255,255,0.4);font-size:10px;">' + v.verse + '</sup> ' + v.text
      ).join(' ');
    } else {
      previewText.textContent = data.verses[0].text;
    }

    // Fetch secondary version
    secondaryVerseData = null;
    previewSecondary.textContent = '';
    if (secondaryVersion && secondaryVersion !== currentVersion) {
      try {
        const url2 = '/api/verses?version=' + encodeURIComponent(secondaryVersion) + '&book=' + encodeURIComponent(currentBook) + '&chapter=' + currentChapter + '&startVerse=' + currentStartVerse + '&endVerse=' + currentEndVerse;
        const res2 = await fetch(url2);
        if (res2.ok) {
          secondaryVerseData = await res2.json();
          const secText = secondaryVerseData.verses.map(v => v.text).join(' ');
          previewSecondary.textContent = secondaryVersion + ': ' + secText;
        }
      } catch (e) { /* secondary version may not have this verse */ }
    }

    addToHistory(data);
    updatePinButton();
    if (isVisible) sendShowVerse();
  } catch (err) {
    previewRef.textContent = 'Error loading verse';
    previewText.textContent = '';
  }
}

// --- Show/Hide ---
function toggleVisibility() {
  if (isVisible) {
    socket.emit('hide');
    isVisible = false;
  } else {
    if (currentVerseData) sendShowVerse();
    isVisible = true;
  }
  updateToggleButton();
}

function sendShowVerse() {
  if (!currentVerseData) return;
  socket.emit('show-verse', {
    verse: {
      version: currentVerseData.version,
      book: currentVerseData.book,
      chapter: currentVerseData.chapter,
      startVerse: currentVerseData.startVerse,
      endVerse: currentVerseData.endVerse,
      verses: currentVerseData.verses
    },
    secondaryVerse: secondaryVerseData || null,
    style: currentStyle,
    animation: currentAnimation
  });
}

function updateToggleButton() {
  if (isVisible) {
    btnToggle.textContent = 'HIDE';
    btnToggle.className = 'btn-toggle showing';
  } else {
    btnToggle.textContent = 'SHOW';
    btnToggle.className = 'btn-toggle hidden-state';
  }
}

// --- Navigation ---
function nextVerse() {
  if (!currentStartVerse || !verseCount) return;
  const rangeSize = currentEndVerse - currentStartVerse;
  const newStart = currentStartVerse + 1;
  const newEnd = newStart + rangeSize;
  if (newEnd > verseCount) return;
  currentStartVerse = newStart;
  currentEndVerse = newEnd;
  selectVerseStart.value = currentStartVerse;
  selectVerseEnd.value = currentEndVerse;
  fetchAndPreview();
}

function prevVerse() {
  if (!currentStartVerse) return;
  const rangeSize = currentEndVerse - currentStartVerse;
  const newStart = currentStartVerse - 1;
  if (newStart < 1) return;
  currentStartVerse = newStart;
  currentEndVerse = newStart + rangeSize;
  selectVerseStart.value = currentStartVerse;
  selectVerseEnd.value = currentEndVerse;
  fetchAndPreview();
}

function nextChapter() {
  if (!currentChapter) return;
  const idx = chapterList.findIndex(c => c.chapter === currentChapter);
  if (idx < 0 || idx >= chapterList.length - 1) return;
  currentChapter = chapterList[idx + 1].chapter;
  currentStartVerse = 1; currentEndVerse = 1;
  selectChapter.value = currentChapter;
  onChapterChange().then(() => {
    selectVerseStart.value = 1; selectVerseEnd.value = 1;
    currentStartVerse = 1; currentEndVerse = 1;
    fetchAndPreview();
  });
}

function prevChapter() {
  if (!currentChapter) return;
  const idx = chapterList.findIndex(c => c.chapter === currentChapter);
  if (idx <= 0) return;
  currentChapter = chapterList[idx - 1].chapter;
  currentStartVerse = 1; currentEndVerse = 1;
  selectChapter.value = currentChapter;
  onChapterChange().then(() => {
    selectVerseStart.value = 1; selectVerseEnd.value = 1;
    currentStartVerse = 1; currentEndVerse = 1;
    fetchAndPreview();
  });
}

// --- Style ---
function selectStyle(style) {
  currentStyle = style;
  updateStyleButtons();
  socket.emit('change-style', { style });
  if (isVisible && currentVerseData) sendShowVerse();
}

function updateStyleButtons() {
  document.querySelectorAll('.btn-style').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.style === currentStyle);
  });
}

// --- Animation ---
function selectAnimation(anim) {
  currentAnimation = anim;
  updateAnimButtons();
  socket.emit('change-animation', { animation: anim });
}

function updateAnimButtons() {
  document.querySelectorAll('.btn-anim').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.anim === currentAnimation);
  });
}

// --- Background ---
function onBgTypeChange() {
  const type = document.getElementById('bg-type').value;
  const valInput = document.getElementById('bg-value');
  const colorInput = document.getElementById('bg-color');
  valInput.style.display = (type === 'image' || type === 'video') ? 'block' : 'none';
  colorInput.style.display = type === 'color' ? 'block' : 'none';
  if (type === 'none') socket.emit('change-background', { type: 'none' });
}

function onBgValueChange() {
  const type = document.getElementById('bg-type').value;
  const value = document.getElementById('bg-value').value.trim();
  if (value) socket.emit('change-background', { type: type, value: value });
}

function onBgColorChange() {
  const value = document.getElementById('bg-color').value;
  socket.emit('change-background', { type: 'color', value: value });
}

// --- Pins ---
async function loadPinsData() {
  try {
    const res = await fetch('/api/pins');
    const data = await res.json();
    pins = data.pins || [];
    renderPins();
  } catch (e) { pins = []; }
}

function renderPins() {
  const container = document.getElementById('pins-list');
  const section = document.getElementById('pins-section');
  if (!container) return;
  container.innerHTML = '';
  if (pins.length === 0) { section.style.display = 'none'; return; }
  section.style.display = 'block';
  for (const pin of pins) {
    const div = document.createElement('div');
    div.className = 'pin-item';
    div.textContent = pin.ref;
    div.onclick = () => goToRef(pin);
    container.appendChild(div);
  }
}

async function togglePin() {
  if (!currentVerseData) return;
  const rangeStr = currentVerseData.startVerse === currentVerseData.endVerse
    ? '' + currentVerseData.startVerse : currentVerseData.startVerse + '-' + currentVerseData.endVerse;
  const ref = currentVerseData.book + ' ' + currentVerseData.chapter + ':' + rangeStr;
  const version = currentVerseData.version;
  const isPinned = pins.find(p => p.ref === ref && p.version === version);
  if (isPinned) {
    await fetch('/api/pins', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: ref, version: version }) });
  } else {
    await fetch('/api/pins', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref: ref, version: version, book: currentVerseData.book, chapter: currentVerseData.chapter, startVerse: currentVerseData.startVerse, endVerse: currentVerseData.endVerse })
    });
  }
  await loadPinsData();
  updatePinButton();
}

function updatePinButton() {
  const btn = document.getElementById('btn-pin');
  if (!btn || !currentVerseData) return;
  const rangeStr = currentVerseData.startVerse === currentVerseData.endVerse
    ? '' + currentVerseData.startVerse : currentVerseData.startVerse + '-' + currentVerseData.endVerse;
  const ref = currentVerseData.book + ' ' + currentVerseData.chapter + ':' + rangeStr;
  const isPinned = pins.find(p => p.ref === ref && p.version === currentVerseData.version);
  btn.classList.toggle('pinned', !!isPinned);
  btn.textContent = isPinned ? 'Pinned' : 'Pin';
}

function goToRef(pin) {
  currentBook = pin.book;
  currentChapter = pin.chapter;
  currentStartVerse = pin.startVerse;
  currentEndVerse = pin.endVerse;
  if (pin.version && pin.version !== currentVersion) selectVersion(pin.version);
  selectBook.value = pin.book;
  onBookChange().then(() => {
    selectChapter.value = pin.chapter;
    onChapterChange().then(() => {
      selectVerseStart.value = pin.startVerse;
      selectVerseEnd.value = pin.endVerse;
      fetchAndPreview();
    });
  });
}

// --- History ---
function addToHistory(data) {
  const rangeStr = data.startVerse === data.endVerse ? '' + data.startVerse : data.startVerse + '-' + data.endVerse;
  const ref = data.book + ' ' + data.chapter + ':' + rangeStr;
  history = history.filter(h => h.ref !== ref);
  history.unshift({ ref: ref, version: data.version, book: data.book, chapter: data.chapter, startVerse: data.startVerse, endVerse: data.endVerse });
  if (history.length > 10) history.pop();
  renderHistory();
}

function renderHistory() {
  const container = document.getElementById('history-list');
  const section = document.getElementById('history-section');
  if (!container) return;
  container.innerHTML = '';
  if (history.length === 0) { section.style.display = 'none'; return; }
  section.style.display = 'block';
  for (const item of history) {
    const div = document.createElement('div');
    div.className = 'history-item';
    div.textContent = item.ref;
    div.onclick = () => goToRef(item);
    container.appendChild(div);
  }
}

// --- Search ---
searchInput.addEventListener('input', () => {
  const val = searchInput.value.trim();
  if (val.length < 2) { searchSuggestions.classList.add('hidden'); return; }
  const ref = parseReference(val);
  if (ref) { searchSuggestions.classList.add('hidden'); return; }
  const suggestions = getBookSuggestions(val);
  if (suggestions.length > 0) {
    searchSuggestions.innerHTML = '';
    for (const name of suggestions.slice(0, 8)) {
      const div = document.createElement('div');
      div.className = 'suggestion-item';
      div.textContent = name;
      div.onclick = () => {
        searchInput.value = name + ' ';
        searchSuggestions.classList.add('hidden');
        searchInput.focus();
      };
      searchSuggestions.appendChild(div);
    }
    searchSuggestions.classList.remove('hidden');
  } else {
    searchSuggestions.classList.add('hidden');
  }
});

searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    searchSuggestions.classList.add('hidden');
    const ref = parseReference(searchInput.value);
    if (ref) {
      currentBook = ref.book;
      currentChapter = ref.chapter;
      currentStartVerse = ref.startVerse;
      currentEndVerse = ref.endVerse;
      selectBook.value = ref.book;
      onBookChange().then(() => {
        selectChapter.value = ref.chapter;
        onChapterChange().then(() => {
          selectVerseStart.value = ref.startVerse;
          selectVerseEnd.value = ref.endVerse;
          fetchAndPreview();
        });
      });
    }
  }
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('.search-wrapper')) {
    searchSuggestions.classList.add('hidden');
  }
});

// --- Settings Modal ---
async function openSettings() {
  document.getElementById('settings-modal').style.display = 'flex';
  try {
    const res = await fetch('/api/connection-info');
    const info = await res.json();
    document.getElementById('url-control').value = info.remoteControl || info.localControl;
    document.getElementById('url-display').value = info.remoteDisplay || info.display;
    document.getElementById('url-local').value = info.localControl;

    // Generate simple QR code for remote control URL
    var qrUrl = info.remoteControl || info.localControl;
    generateQR('qr-canvas', qrUrl);
  } catch (e) {
    document.getElementById('url-control').value = window.location.href;
    document.getElementById('url-display').value = window.location.origin + '/display';
    document.getElementById('url-local').value = 'http://localhost:4000/control';
  }
}

function closeSettings() {
  document.getElementById('settings-modal').style.display = 'none';
}

function copyUrl(inputId) {
  var input = document.getElementById(inputId);
  input.select();
  navigator.clipboard.writeText(input.value).then(function() {
    var btn = document.getElementById('btn-copy-' + inputId.replace('url-', ''));
    btn.textContent = 'Copied!';
    btn.classList.add('copied');
    setTimeout(function() {
      btn.textContent = 'Copy';
      btn.classList.remove('copied');
    }, 2000);
  }).catch(function() {
    // Fallback for older browsers
    document.execCommand('copy');
  });
}

// Minimal QR code generator (draws to canvas)
function generateQR(canvasId, text) {
  var canvas = document.getElementById(canvasId);
  if (!canvas) return;
  var ctx = canvas.getContext('2d');
  var size = 160;
  canvas.width = size;
  canvas.height = size;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  // Simple visual placeholder with the URL text
  // For a real QR code you'd need a library, but this gives a clean display
  ctx.fillStyle = '#1a1a2e';
  ctx.font = 'bold 14px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('Scan QR or', size / 2, 50);
  ctx.fillText('copy URL above', size / 2, 70);

  ctx.font = '11px monospace';
  ctx.fillStyle = '#d4af37';
  // Word wrap the URL
  var words = text.split('/');
  var y = 100;
  var line = '';
  for (var i = 0; i < words.length; i++) {
    var test = line + (line ? '/' : '') + words[i];
    if (ctx.measureText(test).width > size - 20 && line) {
      ctx.fillText(line, size / 2, y);
      line = words[i];
      y += 16;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, size / 2, y);
}

// --- Start ---
init();
