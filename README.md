# OBS Bible Plugin — Design Spec

## Overview

A Node.js web application that provides a Bible scripture overlay for OBS Studio via Browser Source. A control panel (accessible from any device on the network) lets the operator search, browse, and display Bible verses in multiple visual styles — lower thirds and full screen.

## Goals

- Easy to use: big buttons, intuitive navigation, works on phone/tablet
- Multiple display styles switchable on the fly
- Three Bible versions: NLT, NKJV, NIV — bundled as local JSON (offline, instant)
- Verse range support (e.g., John 3:16-18)
- Remote control from any device on the same network

## Tech Stack

- **Node.js + Express** — HTTP server, serves static files and Bible data
- **Socket.IO** — real-time WebSocket communication between controller and display
- **Vanilla HTML/CSS/JS** — no frontend framework, no build tools
- **No database** — Bible data is static JSON files

## Architecture

```
┌─────────────────┐     Socket.IO       ┌──────────────────┐
│  Control Panel   │◄──────────────────►│   Node.js Server  │
│  /control        │                    │   Express +       │
│  (any browser)   │                    │   Socket.IO       │
└─────────────────┘                    └────────┬─────────┘
                                                │
┌─────────────────┐     Socket.IO              │
│  Display Overlay │◄──────────────────────────┘
│  /display        │
│  (OBS Browser    │     Server also serves:
│   Source)         │     - Static HTML/CSS/JS
└─────────────────┘     - Bible JSON data via /api/
```

### Communication Flow

1. Controller sends a command (e.g., `show-verse`, `change-style`, `hide`) via Socket.IO
2. Server relays the command to all connected display clients
3. Display renders the verse with the selected style and CSS animation

Multiple controllers can connect simultaneously. Multiple displays can connect simultaneously (all stay in sync).

## File Structure

```
obs-bible-plugin/
├── server.js              # Express + Socket.IO server
├── package.json
├── data/
│   ├── nlt.json           # NLT Bible text
│   ├── nkjv.json          # NKJV Bible text
│   └── niv.json           # NIV Bible text
├── public/
│   ├── control.html       # Control panel page
│   ├── display.html       # OBS overlay page (transparent bg)
│   ├── css/
│   │   ├── control.css    # Control panel styles
│   │   └── display.css    # Overlay display styles
│   └── js/
│       ├── control.js     # Control panel logic
│       └── display.js     # Display rendering logic
```

## Bible Data Format

Each version is a single JSON file:

```json
{
  "version": "NLT",
  "books": [
    {
      "name": "Genesis",
      "abbrev": "Gen",
      "chapters": [
        {
          "chapter": 1,
          "verses": [
            { "verse": 1, "text": "In the beginning God created the heavens and the earth." },
            { "verse": 2, "text": "The earth was formless and empty..." }
          ]
        }
      ]
    }
  ]
}
```

Files are loaded into memory on server start for fast lookups. The server exposes a simple REST API for the controller to query verses:

- `GET /api/versions` — list available versions
- `GET /api/books?version=NLT` — list books for a version
- `GET /api/verses?version=NLT&book=John&chapter=3&startVerse=16&endVerse=18` — get verse range

## Server (`server.js`)

Responsibilities:
- Serve static files from `public/`
- Load Bible JSON data into memory on startup
- Expose REST API for verse lookups (used by controller)
- Handle Socket.IO connections
- Relay commands from controllers to displays

Socket.IO events:
- `show-verse` — sent by controller, relayed to displays. Payload: `{ version, book, chapter, startVerse, endVerse, text, style }`
- `hide` — sent by controller, relayed to displays. Hides the overlay.
- `change-style` — sent by controller, relayed to displays. Payload: `{ style }`
- `state-sync` — sent to newly connected displays so they show the current verse if one is active

The server maintains current state (active verse, style, visibility) so new display connections get synced immediately.

Default port: 4000 (configurable via `PORT` environment variable).

## Control Panel (`/control`)

### Layout (top to bottom)

**Header bar:**
- App title "OBS Bible" on the left
- Version switcher: three toggle buttons — NLT | NKJV | NIV. Active version is highlighted (gold). Clicking a version switches and re-fetches the current verse in the new version.
- Show/Hide button on the right. Green when showing, red when hidden. Big and obvious.

**Search bar:**
- Text input with placeholder "Search... e.g. John 3:16"
- Parses common formats: "John 3:16", "John 3:16-18", "Jn 3:16", "Romans 8:28"
- Auto-completes book names as you type
- Pressing Enter or selecting a result loads the verse

**Verse selector dropdowns:**
- Book dropdown (all 66 books)
- Chapter dropdown (populates based on selected book)
- Start verse dropdown (populates based on selected chapter)
- End verse dropdown (for ranges; defaults to same as start verse)
- Dropdowns cascade: changing book resets chapter/verse, changing chapter resets verse

**Verse preview:**
- Shows the currently selected verse text with reference label
- Displays verse numbers as superscripts for ranges
- Updates live as you change the selection

**Navigation buttons:**
- Row of 4 large buttons: ◀ Prev Chapter | ◀ Prev Verse | Next Verse ▶ | Next Chapter ▶
- When displaying a range, "next verse" advances both start and end by one, keeping the same range size (e.g., 16-18 becomes 17-19). Stops at the last verse of the chapter. "Prev verse" does the reverse.
- Buttons are large enough for easy tapping on a tablet

**Display style picker:**
- 2x2 grid of style buttons:
  - Clean Gradient (lower third)
  - Solid Bar with Gold Accent (lower third)
  - Frosted Glass (lower third)
  - Full Screen Centered
- Active style is highlighted. Clicking switches the display style in real-time.

### Responsive Design

The control panel is fully responsive:
- Desktop: comfortable layout with all controls visible
- Tablet: same layout, touch-friendly button sizes
- Phone: stacks vertically, larger touch targets

## Display Overlay (`/display`)

### Setup in OBS

- Add a Browser Source pointing to `http://localhost:4000/display`
- Set width/height to match canvas (e.g., 1920x1080)
- Background is fully transparent (OBS Browser Source renders transparent)

### Display Styles

All styles animate in/out with a smooth fade (300ms CSS transition).

**Style 1 — Clean Gradient (lower third):**
- Positioned at the bottom of the screen
- Dark gradient from transparent to 85% black
- Reference line (book, chapter:verse — version) in small uppercase, muted white
- Verse text in white, Georgia/serif font, comfortable line height

**Style 2 — Solid Bar with Gold Accent (lower third):**
- Positioned at the bottom of the screen
- Solid dark navy background (rgba 30, 58, 95, 0.92)
- 3px gold (#d4af37) top border accent line
- Reference line in gold, small uppercase
- Verse text in white, Georgia/serif font

**Style 3 — Frosted Glass (lower third):**
- Positioned at the bottom of the screen
- Semi-transparent white (12% opacity) with backdrop blur (20px)
- Thin white top border (20% opacity)
- Reference line in muted white, small uppercase
- Verse text in white, Georgia/serif font

**Style 4 — Full Screen Centered:**
- Fills the entire screen with a semi-transparent dark background
- Verse text centered both horizontally and vertically
- Reference line above the text, small uppercase, muted
- Small gold decorative line below the text
- Larger font size than lower-third styles

### Verse Number Display

For ranges, each verse number appears as a superscript before its text. Example for John 3:16-18:

> ¹⁶ For God so loved the world... ¹⁷ God sent his Son... ¹⁸ There is no judgment...

### Animation

- **Show:** Fade in + slight slide up (lower thirds) or fade in (full screen). Duration: 300ms ease-out.
- **Hide:** Fade out. Duration: 300ms ease-in.
- **Style change:** Cross-fade between styles. Duration: 300ms.
- **Verse change:** Quick fade out, update text, fade in. Duration: 200ms out + 200ms in.

## Search Parsing

The search bar accepts these formats and maps them to book/chapter/verse:

| Input | Parsed as |
|-------|-----------|
| `John 3:16` | John, chapter 3, verse 16 |
| `John 3:16-18` | John, chapter 3, verses 16-18 |
| `Jn 3:16` | John (abbreviation), chapter 3, verse 16 |
| `1 Corinthians 13:4` | 1 Corinthians, chapter 13, verse 4 |
| `Romans 8` | Romans, chapter 8 (shows verse 1) |

Common abbreviations are supported (Gen, Ex, Lev, Num, Deut, Josh, Judg, etc.).

## Error Handling

- Invalid verse reference: show a subtle error message in the controller preview area ("Verse not found")
- If display disconnects and reconnects, server sends current state to re-sync
- If controller disconnects, display keeps showing the last verse until another controller connects
- If Bible JSON file is missing or malformed, server logs the error and that version is unavailable in the UI

## Setup & Usage

```bash
# Install dependencies
npm install

# Start the server
npm start

# Server runs on http://localhost:4000
# Control panel: http://localhost:4000/control
# Display (for OBS): http://localhost:4000/display
```

### OBS Setup Steps

1. In OBS, add a new Browser Source
2. Set URL to `http://localhost:4000/display`
3. Set width to 1920, height to 1080 (match your canvas)
4. Check "Shutdown source when not visible" (optional)
5. Open `http://localhost:4000/control` in a browser or add as OBS Custom Browser Dock
6. Select a verse, pick a style, hit Show

### Remote Control

Any device on the same local network can access the control panel at `http://<computer-ip>:4000/control`. This lets someone control the Bible display from a phone or tablet during a live service.
