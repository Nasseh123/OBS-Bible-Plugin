const socket = io();
const overlay = document.getElementById('overlay');
const verseContainer = document.getElementById('verse-container');
const referenceEl = document.getElementById('reference');
const verseTextEl = document.getElementById('verse-text');
const secondaryTextEl = document.getElementById('secondary-text');
const bgLayer = document.getElementById('bg-layer');
const bgVideo = document.getElementById('bg-video');

let currentAnimation = 'fade';

socket.emit('register-display');

socket.on('state-sync', (state) => {
  if (state.style) setStyle(state.style);
  if (state.animation) currentAnimation = state.animation;
  if (state.background) applyBackground(state.background);
  if (state.visible) {
    if (state.contentType === 'song' && state.song) {
      renderSong(state.song);
    } else if (state.verse) {
      renderVerse(state.verse);
    }
    if (state.secondaryVerse) {
      renderSecondary(state.secondaryVerse);
    }
    showOverlay();
  } else {
    hideOverlay();
  }
});

socket.on('show-verse', (state) => {
  if (state.style) setStyle(state.style);
  if (state.animation) currentAnimation = state.animation;
  if (state.verse) {
    fadeOutIn(() => {
      renderVerse(state.verse);
      if (state.secondaryVerse) {
        renderSecondary(state.secondaryVerse);
      } else {
        secondaryTextEl.textContent = '';
      }
    });
    showOverlay();
  }
});

socket.on('show-song', (state) => {
  if (state.style) setStyle(state.style);
  if (state.song) {
    fadeOutIn(() => renderSong(state.song));
    showOverlay();
  }
});

socket.on('hide', () => {
  hideOverlay();
});

socket.on('change-style', (data) => {
  setStyle(data.style);
});

socket.on('change-animation', (data) => {
  currentAnimation = data.animation;
});

socket.on('change-background', (data) => {
  applyBackground(data);
});

function setStyle(style) {
  verseContainer.className = 'verse-container style-' + style;
  autoFitText();
}

function renderVerse(data) {
  const startV = data.startVerse;
  const endV = data.endVerse || startV;
  const rangeStr = startV === endV ? '' + startV : startV + '-' + endV;
  referenceEl.textContent = data.book + ' ' + data.chapter + ':' + rangeStr + ' \u2014 ' + data.version;

  if (data.verses && data.verses.length > 1) {
    verseTextEl.innerHTML = data.verses.map(function(v) {
      return '<span class="verse-num">' + v.verse + '</span>' + v.text;
    }).join(' ');
  } else if (data.verses && data.verses.length === 1) {
    verseTextEl.textContent = data.verses[0].text;
  } else if (data.text) {
    verseTextEl.textContent = data.text;
  }

  autoFitText();
}

// --- Auto-fit: shrink font when text overflows the lower third ---
var BASE_FONT_SIZE = 28;
var MIN_FONT_SIZE = 16;
var MAX_LT_HEIGHT = 360; // must match CSS max-height

function autoFitText() {
  // Only scale for lower-third styles, not fullscreen
  var style = verseContainer.className;
  if (style.indexOf('style-fullscreen') !== -1) {
    verseTextEl.style.fontSize = '';
    secondaryTextEl.style.fontSize = '';
    return;
  }

  // Reset to base size first
  verseTextEl.style.fontSize = BASE_FONT_SIZE + 'px';
  secondaryTextEl.style.fontSize = '';

  // Measure and shrink until it fits
  var fontSize = BASE_FONT_SIZE;
  while (fontSize > MIN_FONT_SIZE && verseContainer.scrollHeight > MAX_LT_HEIGHT) {
    fontSize -= 1;
    verseTextEl.style.fontSize = fontSize + 'px';
  }

  // Scale secondary text proportionally
  if (fontSize < BASE_FONT_SIZE) {
    secondaryTextEl.style.fontSize = Math.round(fontSize * 0.75) + 'px';
  }
}

function renderSong(data) {
  referenceEl.textContent = data.title + (data.author ? ' \u2014 ' + data.author : '');
  verseTextEl.textContent = data.text || '';
  secondaryTextEl.textContent = '';
  autoFitText();
}

function renderSecondary(data) {
  if (!data || !data.verses || data.verses.length === 0) {
    secondaryTextEl.textContent = '';
    return;
  }
  var text = data.verses.map(function(v) { return v.text; }).join(' ');
  secondaryTextEl.textContent = data.version + ': ' + text;
}

function showOverlay() {
  overlay.classList.remove('hidden');
  overlay.classList.add('visible');
  applyAnimation();
}

function hideOverlay() {
  overlay.classList.remove('visible');
  overlay.classList.add('hidden');
  verseContainer.classList.remove('animate-in', 'anim-fade', 'anim-zoom', 'anim-slideUp', 'anim-scaleIn');
}

function applyAnimation() {
  verseContainer.classList.remove('animate-in', 'anim-fade', 'anim-zoom', 'anim-slideUp', 'anim-scaleIn');
  void verseContainer.offsetWidth; // force reflow
  verseContainer.classList.add('animate-in', 'anim-' + currentAnimation);
}

function fadeOutIn(updateFn) {
  if (overlay.classList.contains('visible')) {
    overlay.style.transition = 'opacity 0.2s ease-in';
    overlay.style.opacity = '0';
    setTimeout(function() {
      updateFn();
      overlay.style.transition = 'opacity 0.2s ease-out';
      overlay.style.opacity = '1';
      applyAnimation();
    }, 200);
  } else {
    updateFn();
  }
}

function applyBackground(bg) {
  if (!bg || bg.type === 'none') {
    bgLayer.style.background = 'transparent';
    bgLayer.style.backgroundImage = '';
    bgVideo.style.display = 'none';
    bgVideo.pause();
    bgVideo.src = '';
    return;
  }
  if (bg.type === 'color') {
    bgVideo.style.display = 'none';
    bgVideo.pause();
    bgLayer.style.backgroundImage = '';
    bgLayer.style.background = bg.value || '#000000';
  } else if (bg.type === 'image') {
    bgVideo.style.display = 'none';
    bgVideo.pause();
    bgLayer.style.background = '';
    bgLayer.style.backgroundImage = 'url(' + bg.value + ')';
    bgLayer.style.backgroundSize = 'cover';
    bgLayer.style.backgroundPosition = 'center';
  } else if (bg.type === 'video') {
    bgLayer.style.background = '#000';
    bgLayer.style.backgroundImage = '';
    bgVideo.src = bg.value || '';
    bgVideo.style.display = 'block';
    bgVideo.play().catch(function() {});
  }
}
