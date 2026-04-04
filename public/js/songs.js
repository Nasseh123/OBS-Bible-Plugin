// --- Songs Module ---
let songsList = [];
let currentSong = null;
let currentSongLines = [];
let currentSongLineIndex = -1;

async function loadSongsList() {
  const res = await fetch('/api/songs');
  songsList = await res.json();
  renderSongList();
}

function renderSongList(filter) {
  const container = document.getElementById('song-list');
  const filtered = filter
    ? songsList.filter(s => s.title.toLowerCase().includes(filter.toLowerCase()))
    : songsList;
  container.innerHTML = '';
  for (const song of filtered) {
    const div = document.createElement('div');
    div.className = 'song-item' + (currentSong && currentSong.id === song.id ? ' active' : '');
    div.innerHTML = '<div><div class="song-item-title">' + song.title + '</div>' +
      (song.author ? '<div class="song-item-author">' + song.author + '</div>' : '') + '</div>';
    div.onclick = () => selectSong(song.id);
    container.appendChild(div);
  }
}

async function selectSong(id) {
  const res = await fetch('/api/songs/' + id);
  currentSong = await res.json();
  currentSongLines = parseLyrics(currentSong.lyrics);
  currentSongLineIndex = -1;
  renderSongList();
  renderSongEditor();
}

function parseLyrics(lyrics) {
  if (!lyrics) return [];
  return lyrics.split(/\n\n+/).map(section => section.trim()).filter(s => s.length > 0);
}

function renderSongEditor() {
  const editor = document.getElementById('song-editor');
  const titleEl = document.getElementById('song-editor-title');
  const authorEl = document.getElementById('song-editor-author');
  const linesEl = document.getElementById('song-lines');
  if (!currentSong) { editor.style.display = 'none'; return; }
  editor.style.display = 'block';
  titleEl.textContent = currentSong.title;
  authorEl.textContent = currentSong.author || '';
  linesEl.innerHTML = '';
  currentSongLines.forEach((section, i) => {
    const div = document.createElement('div');
    div.className = 'song-line' + (i === currentSongLineIndex ? ' active' : '');
    div.textContent = section;
    div.onclick = () => goToSongLine(i);
    linesEl.appendChild(div);
  });
}

function goToSongLine(index) {
  if (index < 0 || index >= currentSongLines.length) return;
  currentSongLineIndex = index;
  renderSongEditor();
  socket.emit('show-song', {
    title: currentSong.title,
    author: currentSong.author,
    text: currentSongLines[index],
    lineIndex: index,
    totalLines: currentSongLines.length,
    style: typeof currentStyle !== 'undefined' ? currentStyle : 'gradient'
  });
}

function nextSongLine() {
  if (currentSongLineIndex < currentSongLines.length - 1) {
    goToSongLine(currentSongLineIndex + 1);
  }
}

function prevSongLine() {
  if (currentSongLineIndex > 0) {
    goToSongLine(currentSongLineIndex - 1);
  }
}

function showAddSongModal() {
  document.getElementById('add-song-modal').style.display = 'flex';
  document.getElementById('new-song-title').value = '';
  document.getElementById('new-song-author').value = '';
  document.getElementById('new-song-lyrics').value = '';
  document.getElementById('new-song-title').focus();
}

function closeAddSongModal() {
  document.getElementById('add-song-modal').style.display = 'none';
}

async function saveSong() {
  const title = document.getElementById('new-song-title').value.trim();
  const author = document.getElementById('new-song-author').value.trim();
  const lyrics = document.getElementById('new-song-lyrics').value;
  if (!title) return;
  await fetch('/api/songs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, author, lyrics })
  });
  closeAddSongModal();
  await loadSongsList();
}

async function editSongDetails() {
  if (!currentSong) return;
  const title = prompt('Song title:', currentSong.title);
  if (title === null) return;
  const author = prompt('Author:', currentSong.author);
  if (author === null) return;
  await fetch('/api/songs/' + currentSong.id, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, author })
  });
  await loadSongsList();
  await selectSong(currentSong.id);
}

async function deleteSong() {
  if (!currentSong) return;
  if (!confirm('Delete "' + currentSong.title + '"?')) return;
  await fetch('/api/songs/' + currentSong.id, { method: 'DELETE' });
  currentSong = null;
  document.getElementById('song-editor').style.display = 'none';
  await loadSongsList();
}

document.addEventListener('DOMContentLoaded', () => {
  const searchEl = document.getElementById('song-search');
  if (searchEl) {
    searchEl.addEventListener('input', () => {
      renderSongList(searchEl.value);
    });
  }
});
