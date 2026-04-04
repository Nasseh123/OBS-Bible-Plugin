const socket = io();

// --- State ---
let currentVersion = null;
let currentBook = null;
let currentChapter = null;
let currentStartVerse = null;
let currentEndVerse = null;
let currentStyle = 'gradient';
let isVisible = false;
let currentVerseData = null;
let availableVersions = [];
let bookList = [];
let chapterList = [];
let verseCount = 0;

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

// --- Init ---
socket.emit('register-controller');

socket.on('state-sync', (state) => {
  if (state.style) {
    currentStyle = state.style;
    updateStyleButtons();
  }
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
  if (availableVersions.length > 0 && !currentVersion) {
    selectVersion(availableVersions[0]);
  } else if (currentVersion) {
    selectVersion(currentVersion);
  }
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

async function selectVersion(version) {
  currentVersion = version;
  renderVersionButtons();
  const res = await fetch(`/api/books?version=${encodeURIComponent(version)}`);
  bookList = await res.json();
  populateBookSelect();
  if (currentBook) {
    selectBook.value = currentBook;
    await onBookChange();
  }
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
  const res = await fetch(`/api/chapters?version=${encodeURIComponent(currentVersion)}&book=${encodeURIComponent(book)}`);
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
    opt1.value = i;
    opt1.textContent = i;
    selectVerseStart.appendChild(opt1);
    const opt2 = document.createElement('option');
    opt2.value = i;
    opt2.textContent = i;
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
    const url = `/api/verses?version=${encodeURIComponent(currentVersion)}&book=${encodeURIComponent(currentBook)}&chapter=${currentChapter}&startVerse=${currentStartVerse}&endVerse=${currentEndVerse}`;
    const res = await fetch(url);
    if (!res.ok) {
      previewRef.textContent = 'Verse not found';
      previewText.textContent = '';
      previewText.className = 'preview-text preview-error';
      return;
    }
    const data = await res.json();
    currentVerseData = data;
    const rangeStr = data.startVerse === data.endVerse ? `${data.startVerse}` : `${data.startVerse}-${data.endVerse}`;
    previewRef.textContent = `${data.book} ${data.chapter}:${rangeStr} — ${data.version}`;
    previewText.className = 'preview-text';
    if (data.verses.length > 1) {
      previewText.innerHTML = data.verses.map(v =>
        `<sup style="color:rgba(255,255,255,0.4);font-size:10px;">${v.verse}</sup> ${v.text}`
      ).join(' ');
    } else {
      previewText.textContent = data.verses[0].text;
    }
    if (isVisible) {
      sendShowVerse();
    }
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
    if (currentVerseData) {
      sendShowVerse();
    }
    isVisible = true;
  }
  updateToggleButton();
}

function sendShowVerse() {
  if (!currentVerseData) return;
  socket.emit('show-verse', {
    version: currentVerseData.version,
    book: currentVerseData.book,
    chapter: currentVerseData.chapter,
    startVerse: currentVerseData.startVerse,
    endVerse: currentVerseData.endVerse,
    verses: currentVerseData.verses,
    style: currentStyle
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
  currentStartVerse = 1;
  currentEndVerse = 1;
  selectChapter.value = currentChapter;
  onChapterChange().then(() => {
    selectVerseStart.value = 1;
    selectVerseEnd.value = 1;
    currentStartVerse = 1;
    currentEndVerse = 1;
    fetchAndPreview();
  });
}

function prevChapter() {
  if (!currentChapter) return;
  const idx = chapterList.findIndex(c => c.chapter === currentChapter);
  if (idx <= 0) return;
  currentChapter = chapterList[idx - 1].chapter;
  currentStartVerse = 1;
  currentEndVerse = 1;
  selectChapter.value = currentChapter;
  onChapterChange().then(() => {
    selectVerseStart.value = 1;
    selectVerseEnd.value = 1;
    currentStartVerse = 1;
    currentEndVerse = 1;
    fetchAndPreview();
  });
}

// --- Style ---
function selectStyle(style) {
  currentStyle = style;
  updateStyleButtons();
  socket.emit('change-style', { style });
  if (isVisible && currentVerseData) {
    sendShowVerse();
  }
}

function updateStyleButtons() {
  document.querySelectorAll('.btn-style').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.style === currentStyle);
  });
}

// --- Search ---
searchInput.addEventListener('input', () => {
  const val = searchInput.value.trim();
  if (val.length < 2) {
    searchSuggestions.classList.add('hidden');
    return;
  }
  const ref = parseReference(val);
  if (ref) {
    searchSuggestions.classList.add('hidden');
    return;
  }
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

// --- Start ---
init();
