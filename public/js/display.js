const socket = io();
const overlay = document.getElementById('overlay');
const verseContainer = document.getElementById('verse-container');
const referenceEl = document.getElementById('reference');
const verseTextEl = document.getElementById('verse-text');

socket.emit('register-display');

socket.on('state-sync', (state) => {
  if (state.style) {
    setStyle(state.style);
  }
  if (state.visible && state.verse) {
    renderVerse(state.verse);
    showOverlay();
  } else {
    hideOverlay();
  }
});

socket.on('show-verse', (state) => {
  if (state.style) {
    setStyle(state.style);
  }
  if (state.verse) {
    fadeOutIn(() => renderVerse(state.verse));
    showOverlay();
  }
});

socket.on('hide', () => {
  hideOverlay();
});

socket.on('change-style', (data) => {
  setStyle(data.style);
});

function setStyle(style) {
  verseContainer.className = 'verse-container style-' + style;
}

function renderVerse(data) {
  const startV = data.startVerse;
  const endV = data.endVerse || startV;
  const rangeStr = startV === endV ? `${startV}` : `${startV}-${endV}`;
  referenceEl.textContent = `${data.book} ${data.chapter}:${rangeStr} — ${data.version}`;

  if (data.verses && data.verses.length > 1) {
    verseTextEl.innerHTML = data.verses.map(v =>
      `<span class="verse-num">${v.verse}</span>${v.text}`
    ).join(' ');
  } else if (data.verses && data.verses.length === 1) {
    verseTextEl.textContent = data.verses[0].text;
  } else if (data.text) {
    verseTextEl.textContent = data.text;
  }
}

function showOverlay() {
  overlay.classList.remove('hidden');
  overlay.classList.add('visible');
}

function hideOverlay() {
  overlay.classList.remove('visible');
  overlay.classList.add('hidden');
}

function fadeOutIn(updateFn) {
  if (overlay.classList.contains('visible')) {
    overlay.style.transition = 'opacity 0.2s ease-in';
    overlay.style.opacity = '0';
    setTimeout(() => {
      updateFn();
      overlay.style.transition = 'opacity 0.2s ease-out';
      overlay.style.opacity = '1';
    }, 200);
  } else {
    updateFn();
  }
}
