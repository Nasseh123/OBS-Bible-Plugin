// --- Setlist Module ---
let setlistItems = [];
let activeSetlistIndex = -1;

function renderSetlist() {
  const container = document.getElementById('setlist-items');
  const emptyEl = document.getElementById('setlist-empty');
  container.innerHTML = '';
  if (setlistItems.length === 0) {
    emptyEl.style.display = 'block';
    return;
  }
  emptyEl.style.display = 'none';
  setlistItems.forEach((item, i) => {
    const div = document.createElement('div');
    div.className = 'setlist-item' + (i === activeSetlistIndex ? ' active' : '');
    div.innerHTML =
      '<span class="setlist-item-type ' + item.type + '">' + item.type + '</span>' +
      '<span class="setlist-item-label">' + item.label + '</span>' +
      '<button class="setlist-item-remove" onclick="removeSetlistItem(' + i + ')" title="Remove">&times;</button>';
    div.onclick = (e) => {
      if (e.target.classList.contains('setlist-item-remove')) return;
      goToSetlistItem(i);
    };
    container.appendChild(div);
  });
}

function addVerseToSetlist() {
  if (!currentVerseData) return;
  const rangeStr = currentVerseData.startVerse === currentVerseData.endVerse
    ? '' + currentVerseData.startVerse : currentVerseData.startVerse + '-' + currentVerseData.endVerse;
  const label = currentVerseData.book + ' ' + currentVerseData.chapter + ':' + rangeStr + ' (' + currentVerseData.version + ')';
  setlistItems.push({
    type: 'bible',
    label: label,
    data: {
      version: currentVerseData.version,
      book: currentVerseData.book,
      chapter: currentVerseData.chapter,
      startVerse: currentVerseData.startVerse,
      endVerse: currentVerseData.endVerse
    }
  });
  renderSetlist();
}

function addSongToSetlist() {
  if (!currentSong) return;
  setlistItems.push({
    type: 'song',
    label: currentSong.title,
    data: { songId: currentSong.id }
  });
  renderSetlist();
}

function removeSetlistItem(index) {
  setlistItems.splice(index, 1);
  if (activeSetlistIndex >= setlistItems.length) activeSetlistIndex = setlistItems.length - 1;
  renderSetlist();
}

async function goToSetlistItem(index) {
  if (index < 0 || index >= setlistItems.length) return;
  activeSetlistIndex = index;
  const item = setlistItems[index];
  renderSetlist();

  if (item.type === 'bible') {
    switchTab('bible');
    currentBook = item.data.book;
    currentChapter = item.data.chapter;
    currentStartVerse = item.data.startVerse;
    currentEndVerse = item.data.endVerse;
    if (item.data.version !== currentVersion) {
      await selectVersion(item.data.version);
    }
    selectBook.value = item.data.book;
    await onBookChange();
    selectChapter.value = item.data.chapter;
    await onChapterChange();
    selectVerseStart.value = item.data.startVerse;
    selectVerseEnd.value = item.data.endVerse;
    await fetchAndPreview();
  } else if (item.type === 'song') {
    switchTab('songs');
    await selectSong(item.data.songId);
    goToSongLine(0);
  }
}

function nextSetlistItem() {
  if (activeSetlistIndex < setlistItems.length - 1) {
    goToSetlistItem(activeSetlistIndex + 1);
  }
}

function prevSetlistItem() {
  if (activeSetlistIndex > 0) {
    goToSetlistItem(activeSetlistIndex - 1);
  }
}

// Init
document.addEventListener('DOMContentLoaded', () => {
  renderSetlist();
});
