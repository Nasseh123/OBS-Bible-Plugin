const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const fs = require('fs');
const path = require('path');

const app = express();
const server = http.createServer(app);

// Allow connections from any device on the network
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  next();
});
const io = new Server(server);

const PORT = process.env.PORT || 4000;

// --- Bible data loading ---
const bibleData = {};

function loadBibleData() {
  const dataDir = path.join(__dirname, 'data');
  const files = fs.readdirSync(dataDir).filter(f => f.endsWith('.json'));
  for (const file of files) {
    try {
      const raw = fs.readFileSync(path.join(dataDir, file), 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed.version && parsed.books) {
        bibleData[parsed.version] = parsed;
        console.log(`Loaded Bible version: ${parsed.version} (${parsed.books.length} books)`);
      }
    } catch (err) {
      console.error(`Failed to load ${file}:`, err.message);
    }
  }
}

loadBibleData();

// --- Static files ---
app.use(express.static(path.join(__dirname, 'public')));

// --- REST API ---
app.get('/api/versions', (req, res) => {
  const versions = Object.keys(bibleData);
  res.json(versions);
});

app.get('/api/books', (req, res) => {
  const version = req.query.version;
  if (!bibleData[version]) {
    return res.status(404).json({ error: 'Version not found' });
  }
  const books = bibleData[version].books.map(b => ({
    name: b.name,
    abbrev: b.abbrev,
    chapters: b.chapters.length
  }));
  res.json(books);
});

app.get('/api/chapters', (req, res) => {
  const { version, book } = req.query;
  if (!bibleData[version]) {
    return res.status(404).json({ error: 'Version not found' });
  }
  const bookData = bibleData[version].books.find(
    b => b.name.toLowerCase() === book.toLowerCase() || b.abbrev.toLowerCase() === book.toLowerCase()
  );
  if (!bookData) {
    return res.status(404).json({ error: 'Book not found' });
  }
  const chapters = bookData.chapters.map(c => ({
    chapter: c.chapter,
    verseCount: c.verses.length
  }));
  res.json(chapters);
});

app.get('/api/verses', (req, res) => {
  const { version, book, chapter, startVerse, endVerse } = req.query;
  if (!bibleData[version]) {
    return res.status(404).json({ error: 'Version not found' });
  }
  const bookData = bibleData[version].books.find(
    b => b.name.toLowerCase() === book.toLowerCase() || b.abbrev.toLowerCase() === book.toLowerCase()
  );
  if (!bookData) {
    return res.status(404).json({ error: 'Book not found' });
  }
  const chapterData = bookData.chapters.find(c => c.chapter === parseInt(chapter));
  if (!chapterData) {
    return res.status(404).json({ error: 'Chapter not found' });
  }
  const start = parseInt(startVerse) || 1;
  const end = parseInt(endVerse) || start;
  const verses = chapterData.verses.filter(v => v.verse >= start && v.verse <= end);
  if (verses.length === 0) {
    return res.status(404).json({ error: 'Verses not found' });
  }
  res.json({
    version,
    book: bookData.name,
    chapter: chapterData.chapter,
    startVerse: start,
    endVerse: end,
    totalVerses: chapterData.verses.length,
    verses
  });
});

// --- Songs data ---
const songsFile = path.join(__dirname, 'data', 'songs.json');

function loadSongs() {
  try {
    if (fs.existsSync(songsFile)) {
      return JSON.parse(fs.readFileSync(songsFile, 'utf-8'));
    }
  } catch (err) {
    console.error('Failed to load songs:', err.message);
  }
  return { songs: [] };
}

function saveSongs(data) {
  fs.writeFileSync(songsFile, JSON.stringify(data, null, 2));
}

app.get('/api/songs', (req, res) => {
  const data = loadSongs();
  res.json(data.songs.map(s => ({ id: s.id, title: s.title, author: s.author })));
});

app.get('/api/songs/:id', (req, res) => {
  const data = loadSongs();
  const song = data.songs.find(s => s.id === req.params.id);
  if (!song) return res.status(404).json({ error: 'Song not found' });
  res.json(song);
});

app.post('/api/songs', express.json(), (req, res) => {
  const data = loadSongs();
  const song = {
    id: 'song-' + Date.now(),
    title: req.body.title || 'Untitled',
    author: req.body.author || '',
    lyrics: req.body.lyrics || ''
  };
  data.songs.push(song);
  saveSongs(data);
  res.json(song);
});

app.put('/api/songs/:id', express.json(), (req, res) => {
  const data = loadSongs();
  const idx = data.songs.findIndex(s => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Song not found' });
  data.songs[idx] = { ...data.songs[idx], ...req.body };
  saveSongs(data);
  res.json(data.songs[idx]);
});

app.delete('/api/songs/:id', (req, res) => {
  const data = loadSongs();
  data.songs = data.songs.filter(s => s.id !== req.params.id);
  saveSongs(data);
  res.json({ ok: true });
});

// --- Pins & History ---
const pinsFile = path.join(__dirname, 'data', 'pins.json');

function loadPins() {
  try {
    if (fs.existsSync(pinsFile)) {
      return JSON.parse(fs.readFileSync(pinsFile, 'utf-8'));
    }
  } catch (err) {
    console.error('Failed to load pins:', err.message);
  }
  return { pins: [] };
}

function savePins(data) {
  fs.writeFileSync(pinsFile, JSON.stringify(data, null, 2));
}

app.get('/api/pins', (req, res) => {
  res.json(loadPins());
});

app.post('/api/pins', express.json(), (req, res) => {
  const data = loadPins();
  const pin = req.body;
  const exists = data.pins.find(p => p.ref === pin.ref && p.version === pin.version);
  if (!exists) {
    data.pins.push(pin);
    savePins(data);
  }
  res.json(data);
});

app.delete('/api/pins', express.json(), (req, res) => {
  const data = loadPins();
  const { ref, version } = req.body;
  data.pins = data.pins.filter(p => !(p.ref === ref && p.version === version));
  savePins(data);
  res.json(data);
});

// --- Connection info API ---
app.get('/api/connection-info', (req, res) => {
  const os = require('os');
  const nets = os.networkInterfaces();
  let localIP = null;
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        localIP = net.address;
        break;
      }
    }
    if (localIP) break;
  }
  res.json({
    localControl: `http://localhost:${PORT}/control`,
    remoteControl: localIP ? `http://${localIP}:${PORT}/control` : null,
    display: `http://localhost:${PORT}/display`,
    remoteDisplay: localIP ? `http://${localIP}:${PORT}/display` : null,
    ip: localIP,
    port: PORT
  });
});

// --- Routes for control and display pages ---
app.get('/control', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'control.html'));
});

app.get('/display', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'display.html'));
});

// --- Socket.IO ---
let currentState = {
  visible: false,
  style: 'gradient',
  contentType: 'verse',
  verse: null,
  song: null,
  animation: 'fade',
  background: { type: 'none' },
  secondaryVersion: null
};

io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);

  socket.on('register-display', () => {
    socket.join('displays');
    socket.emit('state-sync', currentState);
  });

  socket.on('register-controller', () => {
    socket.join('controllers');
    socket.emit('state-sync', currentState);
  });

  socket.on('show-verse', (data) => {
    currentState.visible = true;
    currentState.contentType = 'verse';
    currentState.verse = data.verse || data;
    currentState.secondaryVerse = data.secondaryVerse || null;
    currentState.style = data.style || currentState.style;
    currentState.animation = data.animation || currentState.animation;
    io.to('displays').emit('show-verse', currentState);
  });

  socket.on('hide', () => {
    currentState.visible = false;
    io.to('displays').emit('hide');
  });

  socket.on('change-style', (data) => {
    currentState.style = data.style;
    io.to('displays').emit('change-style', data);
  });

  socket.on('show-song', (data) => {
    currentState.visible = true;
    currentState.contentType = 'song';
    currentState.song = data;
    currentState.style = data.style || currentState.style;
    io.to('displays').emit('show-song', { ...currentState });
  });

  socket.on('change-animation', (data) => {
    currentState.animation = data.animation;
    io.to('displays').emit('change-animation', data);
  });

  socket.on('change-background', (data) => {
    currentState.background = data;
    io.to('displays').emit('change-background', data);
  });

  socket.on('disconnect', () => {
    console.log(`Client disconnected: ${socket.id}`);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const os = require('os');
  const nets = os.networkInterfaces();
  let localIP = 'localhost';
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        localIP = net.address;
        break;
      }
    }
  }
  console.log(`OBS Bible Plugin running on http://localhost:${PORT}`);
  console.log(`  Control panel: http://localhost:${PORT}/control`);
  console.log(`  Remote control: http://${localIP}:${PORT}/control`);
  console.log(`  Display (OBS):  http://localhost:${PORT}/display`);
});
