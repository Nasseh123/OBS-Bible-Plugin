#!/usr/bin/env node
/**
 * download-bibles.js
 *
 * Downloads public domain Bible versions (KJV, WEB) from bible-api.com
 * and saves them to data/kjv.json and data/web.json in the plugin's JSON format.
 *
 * Usage:
 *   node scripts/download-bibles.js            # downloads both KJV and WEB
 *   node scripts/download-bibles.js kjv        # downloads KJV only
 *   node scripts/download-bibles.js web        # downloads WEB only
 *
 * Make executable (optional):
 *   chmod +x scripts/download-bibles.js
 *   ./scripts/download-bibles.js
 *
 * No external dependencies required — uses only built-in Node.js modules.
 */

'use strict';

const https = require('https');
const fs = require('fs');
const path = require('path');

// ─── Book list with abbreviations and chapter counts ──────────────────────────

const BOOKS = [
  { name: 'Genesis',         abbrev: 'Gen',    chapters: 50 },
  { name: 'Exodus',          abbrev: 'Ex',     chapters: 40 },
  { name: 'Leviticus',       abbrev: 'Lev',    chapters: 27 },
  { name: 'Numbers',         abbrev: 'Num',    chapters: 36 },
  { name: 'Deuteronomy',     abbrev: 'Deut',   chapters: 34 },
  { name: 'Joshua',          abbrev: 'Josh',   chapters: 24 },
  { name: 'Judges',          abbrev: 'Judg',   chapters: 21 },
  { name: 'Ruth',            abbrev: 'Ruth',   chapters: 4  },
  { name: '1 Samuel',        abbrev: '1Sam',   chapters: 31 },
  { name: '2 Samuel',        abbrev: '2Sam',   chapters: 24 },
  { name: '1 Kings',         abbrev: '1Ki',    chapters: 22 },
  { name: '2 Kings',         abbrev: '2Ki',    chapters: 25 },
  { name: '1 Chronicles',    abbrev: '1Chr',   chapters: 29 },
  { name: '2 Chronicles',    abbrev: '2Chr',   chapters: 36 },
  { name: 'Ezra',            abbrev: 'Ezr',    chapters: 10 },
  { name: 'Nehemiah',        abbrev: 'Neh',    chapters: 13 },
  { name: 'Esther',          abbrev: 'Est',    chapters: 10 },
  { name: 'Job',             abbrev: 'Job',    chapters: 42 },
  { name: 'Psalms',          abbrev: 'Ps',     chapters: 150 },
  { name: 'Proverbs',        abbrev: 'Prov',   chapters: 31 },
  { name: 'Ecclesiastes',    abbrev: 'Eccl',   chapters: 12 },
  { name: 'Song of Solomon', abbrev: 'Song',   chapters: 8  },
  { name: 'Isaiah',          abbrev: 'Isa',    chapters: 66 },
  { name: 'Jeremiah',        abbrev: 'Jer',    chapters: 52 },
  { name: 'Lamentations',    abbrev: 'Lam',    chapters: 5  },
  { name: 'Ezekiel',         abbrev: 'Ezek',   chapters: 48 },
  { name: 'Daniel',          abbrev: 'Dan',    chapters: 12 },
  { name: 'Hosea',           abbrev: 'Hos',    chapters: 14 },
  { name: 'Joel',            abbrev: 'Joel',   chapters: 3  },
  { name: 'Amos',            abbrev: 'Amos',   chapters: 9  },
  { name: 'Obadiah',         abbrev: 'Obad',   chapters: 1  },
  { name: 'Jonah',           abbrev: 'Jonah',  chapters: 4  },
  { name: 'Micah',           abbrev: 'Mic',    chapters: 7  },
  { name: 'Nahum',           abbrev: 'Nah',    chapters: 3  },
  { name: 'Habakkuk',        abbrev: 'Hab',    chapters: 3  },
  { name: 'Zephaniah',       abbrev: 'Zeph',   chapters: 3  },
  { name: 'Haggai',          abbrev: 'Hag',    chapters: 2  },
  { name: 'Zechariah',       abbrev: 'Zech',   chapters: 14 },
  { name: 'Malachi',         abbrev: 'Mal',    chapters: 4  },
  { name: 'Matthew',         abbrev: 'Matt',   chapters: 28 },
  { name: 'Mark',            abbrev: 'Mark',   chapters: 16 },
  { name: 'Luke',            abbrev: 'Luke',   chapters: 24 },
  { name: 'John',            abbrev: 'John',   chapters: 21 },
  { name: 'Acts',            abbrev: 'Acts',   chapters: 28 },
  { name: 'Romans',          abbrev: 'Rom',    chapters: 16 },
  { name: '1 Corinthians',   abbrev: '1Cor',   chapters: 16 },
  { name: '2 Corinthians',   abbrev: '2Cor',   chapters: 13 },
  { name: 'Galatians',       abbrev: 'Gal',    chapters: 6  },
  { name: 'Ephesians',       abbrev: 'Eph',    chapters: 6  },
  { name: 'Philippians',     abbrev: 'Phil',   chapters: 4  },
  { name: 'Colossians',      abbrev: 'Col',    chapters: 4  },
  { name: '1 Thessalonians', abbrev: '1Thess', chapters: 5  },
  { name: '2 Thessalonians', abbrev: '2Thess', chapters: 3  },
  { name: '1 Timothy',       abbrev: '1Tim',   chapters: 6  },
  { name: '2 Timothy',       abbrev: '2Tim',   chapters: 4  },
  { name: 'Titus',           abbrev: 'Titus',  chapters: 3  },
  { name: 'Philemon',        abbrev: 'Phlm',   chapters: 1  },
  { name: 'Hebrews',         abbrev: 'Heb',    chapters: 13 },
  { name: 'James',           abbrev: 'Jas',    chapters: 5  },
  { name: '1 Peter',         abbrev: '1Pet',   chapters: 5  },
  { name: '2 Peter',         abbrev: '2Pet',   chapters: 3  },
  { name: '1 John',          abbrev: '1Jn',    chapters: 5  },
  { name: '2 John',          abbrev: '2Jn',    chapters: 1  },
  { name: '3 John',          abbrev: '3Jn',    chapters: 1  },
  { name: 'Jude',            abbrev: 'Jude',   chapters: 1  },
  { name: 'Revelation',      abbrev: 'Rev',    chapters: 22 },
];

// ─── Versions to download ─────────────────────────────────────────────────────

const VERSIONS = [
  { id: 'kjv', label: 'KJV', outputFile: 'kjv.json' },
  { id: 'web', label: 'WEB', outputFile: 'web.json' },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

const DATA_DIR = path.resolve(__dirname, '..', 'data');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Fetch a URL and return the parsed JSON body.
 * Follows a single redirect (30x) automatically.
 */
function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const request = (targetUrl) => {
      https.get(targetUrl, { headers: { 'User-Agent': 'obs-bible-plugin/1.0' } }, (res) => {
        // Follow redirect
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return request(res.headers.location);
        }

        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode} for ${targetUrl}`));
        }

        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { raw += chunk; });
        res.on('end', () => {
          try {
            resolve(JSON.parse(raw));
          } catch (e) {
            reject(new Error(`Invalid JSON from ${targetUrl}: ${e.message}`));
          }
        });
      }).on('error', reject);
    };

    request(url);
  });
}

/**
 * Encode a book name for use in a bible-api.com URL.
 * Spaces become '+', e.g. "1 Samuel" -> "1+Samuel".
 */
function encodeBookName(name) {
  return name.replace(/ /g, '+');
}

/**
 * Fetch a single chapter from bible-api.com.
 * Returns an array of { verse, text } objects.
 */
async function fetchChapter(bookName, chapterNum, translationId, attempt = 1) {
  const encoded = encodeBookName(bookName);
  const url = `https://bible-api.com/${encoded}+${chapterNum}?translation=${translationId}`;

  try {
    const data = await fetchJson(url);

    if (!data || !Array.isArray(data.verses)) {
      throw new Error('Unexpected response shape — missing "verses" array');
    }

    return data.verses.map((v) => ({
      verse: v.verse,
      text: (v.text || '').trim(),
    }));
  } catch (err) {
    if (attempt === 1) {
      // Wait a bit longer then retry once
      await sleep(1000);
      return fetchChapter(bookName, chapterNum, translationId, 2);
    }
    // Second failure — log and return an empty chapter so we don't abort everything
    console.error(`    [ERROR] Skipping ${bookName} ${chapterNum} (${translationId}): ${err.message}`);
    return [];
  }
}

// ─── Core download logic ──────────────────────────────────────────────────────

async function downloadVersion(version) {
  const { id, label, outputFile } = version;
  console.log(`\nDownloading ${label}...`);

  const bibleData = {
    version: label,
    books: [],
  };

  for (const book of BOOKS) {
    const bookEntry = {
      name: book.name,
      abbrev: book.abbrev,
      chapters: [],
    };

    for (let ch = 1; ch <= book.chapters; ch++) {
      process.stdout.write(
        `\r  ${label}: ${book.name} — chapter ${ch}/${book.chapters}   `
      );

      const verses = await fetchChapter(book.name, ch, id);

      bookEntry.chapters.push({
        chapter: ch,
        verses,
      });

      // Respectful delay between requests
      await sleep(200);
    }

    // Move to new line after finishing a book
    process.stdout.write('\n');
    bibleData.books.push(bookEntry);
  }

  // Write output
  const outputPath = path.join(DATA_DIR, outputFile);
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(bibleData, null, 2), 'utf8');
  console.log(`\nSaved ${label} to ${outputPath}`);
}

// ─── Entry point ──────────────────────────────────────────────────────────────

async function main() {
  const arg = (process.argv[2] || '').toLowerCase();

  let versionsToDownload;
  if (arg === 'kjv') {
    versionsToDownload = VERSIONS.filter((v) => v.id === 'kjv');
  } else if (arg === 'web') {
    versionsToDownload = VERSIONS.filter((v) => v.id === 'web');
  } else if (arg === '' || arg === 'all') {
    versionsToDownload = VERSIONS;
  } else {
    console.error(`Unknown translation "${arg}". Valid options: kjv, web (or omit for both).`);
    process.exit(1);
  }

  console.log('Bible download script starting...');
  console.log(`Translations to download: ${versionsToDownload.map((v) => v.label).join(', ')}`);
  console.log('Source: bible-api.com (no API key required)');
  console.log('Note: ~200ms delay between requests to be respectful to the free API.\n');

  const startTime = Date.now();

  for (const version of versionsToDownload) {
    await downloadVersion(version);
  }

  const elapsed = ((Date.now() - startTime) / 1000 / 60).toFixed(1);
  console.log(`\nAll done! Total time: ${elapsed} minutes.`);
}

main().catch((err) => {
  console.error('Fatal error:', err.message);
  process.exit(1);
});
