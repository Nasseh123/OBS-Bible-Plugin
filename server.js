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
  verse: null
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
    currentState.verse = data;
    currentState.style = data.style || currentState.style;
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
