# Grimoire

A browser-based chess application for analysis, playing against Stockfish, and
opening practice with your own saved games. Positions can be played, annotated,
saved as PGN, replayed, and drilled in randomized training rounds.

Built with Angular, TypeScript, SCSS, [chess.js](https://github.com/jhlywa/chess.js),
[Stockfish.js](https://github.com/nmrugg/stockfish.js), Firebase Authentication,
and Firebase Realtime Database.

## Features

**Board and play**

- Responsive chessboard with coordinates on all four sides and SVG pieces
  (`public/img/chess-pieces/`).
- Move pieces by clicking or by **drag and drop** with mouse or touch. Legal
  destinations are highlighted while dragging; illegal drops snap back.
- Castling, en passant, promotion, check, checkmate, and draw detection.
- Animated piece movement (disabled by reduced-motion preferences) and a
  reversible board perspective.
- Selectable board color themes (**Board colors** in the game menu), remembered in
  the browser.
- English/German language switcher (**EN | DE**, top right of every page and in
  the game menu bar), remembered in the browser (`grimoire.language`); the first
  visit follows the browser language. English texts are the translation keys,
  the German texts are in [src/app/core/i18n/de/](./src/app/core/i18n/de/).
  A test fails if a translated text has no German entry. Opening names stay in
  English. The German legal pages are unreviewed translations of the English drafts.
- Opening names and ECO codes, using a local snapshot of
  [Lichess chess-openings](https://github.com/lichess-org/chess-openings).
  Names are in English. The latest known opening is retained as play continues;
  replay and training only use positions already reached. No positions are sent
  to Lichess. The data is dedicated to the public domain under CC0.
- Two-column layout from 1000 px width: board on the left; analysis, opening,
  move history and the move toolbar on the right. Narrower windows use a single
  column.

**Free board (play, analysis and annotation)**

- Move history grouped by move number, with **variations** as a collapsible tree
  below their turn. Click a move to jump to that position, step through with
  the move toolbar (start, previous, next, end), or use the arrow keys: left and
  right by one move, up and down to the start and end.
- Add a **comment to any move**. Comments and variations are written into the
  saved PGN, and both are read from imported PGNs.
- Paste a PGN into an empty history to load a game.
- Continuous Stockfish analysis with an evaluation bar next to the board.

**Stockfish**

- Local analysis with three numbered candidate lines, and further ones on request.
- Games against the engine as White or Black on ten strength levels.
- A dialog at the end of an engine game offers a new game, analysis of the
  game, saving it, or a return to the menu.

**Accounts and library**

- Email/password registration with email verification, login, restored
  sessions, logout, and account deletion.
- Guest access without an account: games against Stockfish without saving, and
  training with the built-in example repertoire.
- Personal folders containing games saved as PGN text in Firebase.
- Step-by-step replay and randomized folder training for either color.
- Individual game and folder deletion with confirmation.

## Local setup

Use a Node.js release supported by Angular 21 and npm. The package manager
declared in [package.json](./package.json) is npm 11.9.0.

```bash
npm ci
npm start
```

The development server opens at `http://localhost:4200/`. Configure Firebase
before registering an account or using saved games.

### Commands

| Command | Purpose |
| --- | --- |
| `npm start` | Start the development server and open the browser |
| `npm run build` | Create the production build in `dist/grimoire/` |
| `npm run watch` | Rebuild the development configuration on changes |
| `npm test` | Run unit tests in watch mode |
| `npm test -- --watch=false` | Run unit tests once |

Tests use Vitest with jsdom through the Angular unit-test builder. To run a
single spec file:

```bash
npx ng test --watch=false --include src/app/features/board/play-ground/play-ground.spec.ts
```

Firebase is not mocked at module level: the Firebase adapters receive their
Firebase functions through the `FIREBASE_API` injection token, which specs
replace with test doubles. No end-to-end test runner is
configured, and the unit tests do not verify deployed database permissions or
live connectivity.

To regenerate the opening data, update the pinned revision in
`scripts/update-openings.mjs` and run `node scripts/update-openings.mjs`.

## Firebase setup

### Authentication and project configuration

The login and registration fields accept at most 42 characters. Registration
trims leading and trailing whitespace and collapses runs of whitespace to one
space. The resulting name must be 4–42 ASCII letters, digits, or underscores,
with single spaces allowed between groups. Names preserve letter case but are
unique without regard to ASCII letter case or repeated whitespace in the input.
Existing accounts with longer email addresses or passwords cannot sign in
through this form.

The Firebase web configuration is in
[firebase.ts](./src/app/core/firebase.ts). When using your own Firebase
project, replace it with that project's web app configuration.

1. In Firebase Console, enable **Authentication > Sign-in method >
   Email/Password**.
2. Under **Authentication > Settings > Authorized domains**, add your deployment
   domain and `localhost` if needed.
3. Create or select a **Realtime Database** and ensure its URL matches
   `databaseURL` in the web configuration.
4. Review and publish the database rules described below.
5. Before public launch, configure password policy, email enumeration
   protection, appropriate quotas, and any applicable App Check protection.

Registration creates the Firebase Auth account, sets its display name, and
atomically creates both the profile and a lowercase username reservation in
Realtime Database. Firebase rules enforce the reservation and its ownership.
The database profile, not Firebase Auth's separately editable display name, is
the authoritative name displayed by the app. If profile creation fails, the
app attempts to remove the new Auth account and any committed profile; rollback
failures are explicitly reported.
After successful account/profile creation, the app requests an English-language
verification email using Firebase's configured template and hosted action handler.
Check the English template in Firebase Authentication before deployment.
Authorize `grimoire.julian-hergert.de` in Firebase Authentication for the return
URL. If sending fails, the account remains available and an explicit error is
shown. Unverified users can resend the email from the main menu. Verification
is required for signed-in gameplay and library access. **I have verified**
reloads the user and forces an ID token refresh before unlocking these features.
Unverified users can still resend mail, sign out, or delete their account in
Settings; guest access is unchanged. Once published, the supplied database rules
also require verified email for reading or saving library data. Existing accounts
with unverified email must verify as well.
Passwords are sent to Firebase Authentication, never stored in the application's
Realtime Database. Firebase Analytics is not initialized.

### Database rules

The complete rules for profiles and saved games are in
[database.rules.json](./database.rules.json).

**These rules are not deployed automatically.** In Firebase Console, open
**Realtime Database > Rules**, merge them with any existing application rules,
and publish. Do not retain public read/write grants at the root or other
ancestors: parent grants cannot be restricted by child rules.

The supplied rules:

- Allow signed-in users to access only their own profile.
- Enforce immutable profiles and case-insensitive username reservations created
  and removed together. Authenticated users can read an individual reservation
  to distinguish an occupied name from another registration failure; they
  cannot list all reservations. This permits guessing individual names.
- Require the owner's `auth.token.email_verified === true` for reading or
  creating/updating game-library data.
- Allow owners to delete their library data even before email verification,
  so account deletion remains possible. Profile creation and deletion also
  remain possible before verification.
- Validate folder names, game names, and PGN field sizes.
- Reject unexpected fields in the documented records.

After publishing, verify with two accounts that one cannot access the other's
data, and that unauthenticated access is denied. Also test an unverified account:
profile creation must succeed, library reads and writes must fail, and deleting
its own profile and library together must succeed. After email verification and
**I have verified** (forced token refresh), library reads and writes must succeed.
Do not grant broader read/write access at parent paths to work around failures.
A `PERMISSION_DENIED` error
when opening the library or creating a folder commonly means the `gameLibrary`
rules have not been published or do not match the signed-in user.

### Migrating existing usernames

**Do not publish the new app or rules against existing accounts before this
migration.** Existing profiles are not automatically reserved. The new rules
require each profile to have a matching reservation, including for account
deletion. Old clients cannot create or delete profiles under the new rules.

1. Schedule maintenance and prevent registration and profile/account changes
   for the entire migration. Back up the database and existing rules securely.
   Ensure no old clients can write while the export and import are in progress.
2. With the Firebase CLI authenticated to the correct project, export the
   `/users` node to a private local file:

   ```powershell
   firebase database:get /users --project grimoire-base --output C:\private\users-export.json
   ```

3. Generate an index in a new file:

   ```powershell
   node scripts\prepare-username-index.mjs C:\private\users-export.json C:\private\username-index.json
   ```

   The script refuses invalid names and duplicates, including names differing
   only in case. Resolve each reported conflict with the affected users, update
   their profiles, export again, and rerun. Names with leading/trailing or
   repeated spaces, non-ASCII characters, or other unsupported characters must
   also be changed to the canonical format (single spaces between words). Do
   not discard or merge accounts. The output contains user IDs; keep both files
   private and remove them securely when no longer needed. Replace `C:\private`
   with an existing private directory outside the repository.
4. Confirm `/usernames` is empty and that the export still matches the live
   `/users` data. Import the generated object **only at `/usernames`**, never at
   the database root. `database:set` replaces the selected node:

   ```powershell
   firebase database:set /usernames C:\private\username-index.json --project grimoire-base
   ```

5. Publish the new database rules and deploy the new app while maintenance is
   still active. Verify the reservations against the current profiles, then
   test registration, duplicate rejection, sign-in and deletion with disposable
   accounts before reopening. Do not allow old clients to continue registering.
   The migration and deployment are administrative steps; the app does not
   perform them automatically.

To test the checked-in rules locally, install Firebase CLI and a Java version
supported by that CLI, then run:

```powershell
firebase emulators:exec --only database --project demo-grimoire "node scripts\test-username-rules.mjs"
```

### Data layout

```text
users/
  {uid}/
    username

usernames/
  {lowercase-username-with-single-spaces}: {uid}

gameLibrary/
  {uid}/
    folders/
      {folderId}/
        name
        color        ("w" or "b", defaults to "w" for older folders)
        games/
          {gameId}/
            name
            pgn
```

Folders are logical database records, not Firebase Storage directories. PGNs
are stored as text, not uploaded `.pgn` files. Names accept 1 to 100 characters;
PGN text is limited to 100,000 characters.

### Public API key

Firebase web API keys identify the project; they are not Admin SDK credentials
or a replacement for authorization. They are necessarily visible in client
code, including when supplied through build-time environment variables.

In Google Cloud Console under **APIs & Services > Credentials**, verify that the
Firebase browser key allows only the required Firebase-related APIs. Do not
allow Gemini Developer API / Generative Language API or unrelated services on
this public key; use separate, appropriately protected keys for those services.

Only after verifying the key's purpose and restrictions should a GitHub
secret-scanning alert for the public Firebase web key be closed as a false
positive. Private keys and service-account credentials must never be shipped to
the browser or committed.

See [Firebase API key guidance](https://firebase.google.com/docs/projects/api-keys).
Data access is enforced by Firebase Security Rules, not by hiding the web key.

## Playing chess

After signing in, **About** (`/about`) explains the app until you tick **From
now on, start on the home page** below the text; the choice is stored in the
browser.

After signing in, the pages share one frame: a sidebar (a tab bar at the bottom
on phones) leads to **Home** (`/`), **Repertoire** (`/repertoire`), **Board**
(`/play`), **Stockfish**, **About** (`/about`), **Settings**
(account, `/settings`) and **Log Out**. The browser's back button moves between these pages. The board
stays as it is while you visit other pages; **Board** in the sidebar returns to
it. Reloading `/play` starts a fresh board.

Select **Board** in the sidebar to analyse and build your repertoire. It opens a
free board, or returns to the board that is already open. White moves first.

1. Click a piece to select it and show its legal destinations, or drag it.
2. Click or drop it on a destination to move or capture.
3. Click the selected piece again to deselect it.

Moves appear in the history in standard algebraic notation (SAN), grouped by
move number with White and Black columns. Click a move to show that position;
the toolbar below the history steps through the current line.

Going back and playing a different move adds a **variation**; the earlier moves
stay. Variations hang as branches below the turn they replace a move of; the
counter next to that turn (▾) collapses and opens them. A collapsed turn opens
again when it gets a new line or the current move is inside it.
The first continuation recorded is the main line. **Delete from this move**
removes the current move and everything after it; if that was the main line, the
next variation takes its place.

Use the ☰ game menu for these controls. From 1000 px width the same actions
appear in a navbar at the top instead. The arrow button next to the logo
collapses the sidebar to its icons and opens it again; the choice is remembered.
On phones the tab bar is hidden on the board.

| Control | Behavior |
| --- | --- |
| **Analyse position** | Toggle analysis (games against Stockfish only; the free board always analyses) |
| **Create New** / **New game** | Immediately reset the position, move list and comments |
| **Flip board** | Switch perspective, coordinates, and animation direction without changing the game |
| **Board colors** | Open the board color dialog |
| **Main Menu** | Close the board and go to the home page; unsaved progress is discarded |
| **Log Out** | Sign out and return to the login form (not shown to guests) |

Signed-in users see **Main Menu** and **Log Out** in the game menu only up to
800 px width; on wider screens the sidebar offers them.

**Save to repertoire** in the history header opens the library to name the game
and choose a folder.

### Comments and PGN import

The comment button (💬) in a history row belongs to the current move if it is in
that row, otherwise to the row's last move. In a variation it appears next to the
current move. Press Enter to keep a comment, Escape to cancel; an empty comment
removes it. Comments are limited to 500 characters and braces are replaced by
parentheses. They are written into the PGN after their move.

With an empty history, **PGN einfügen** lets you paste a PGN and load it,
including its variations.

### Board colors

**Board colors** in the game menu opens a dialog whose **Change board colors** button cycles through
the Classic, Walnut, Forest, Ocean, Rose, and Custom themes. The choice applies
to light and dark squares and is stored in the browser's `localStorage`.

With the **Custom** theme every square of the preview is a color picker: hover
a square (it is outlined) and click it to choose its color in the browser's
color picker. Both light squares share one color, and so do both dark squares.
Custom colors are opaque `#rrggbb` values, remembered separately from the
selected theme.

Promotion shows queen, rook, bishop, and knight in a circle over the board.
Cancel or the Escape key returns to the board
without making the promotion move. Piece movement is animated, including both
pieces during castling; moves made by dragging are not animated a second time.

`chess.js` validates legal moves and king safety. The status reports check,
checkmate, stalemate, insufficient material, threefold repetition, and the
fifty-move rule. In this casual mode, threefold repetition and fifty moves end
the game automatically rather than requiring a draw claim.

## Saving, replaying, and deleting games

The signed-in home page lists your folders; click a folder's row to train it, or
select **New repertoire** to manage them. Open **Repertoire** from the sidebar to create named
folders and browse their games. You can also create a folder from the save screen.

To save a game:

1. Make at least one move and select **Save to repertoire**.
2. Enter a game name and select a folder.
3. Select **Save PGN** and wait for confirmation.

Opening the save screen preserves the current board while you choose a folder.
**Save to repertoire** always creates a new entry.

Expand a folder and select a game to open it at the start position. You can step
through it, add variations and comments, and analyse positions. **Save changes**
in the history header overwrites that game; leaving the board without it discards
the changes. **Create New** detaches the board from the saved game.

**new line** at the bottom left of an expanded folder closes the repertoire and
opens a fresh free board.

The trash button beside each game asks for confirmation before permanently
deleting that game's record from Firebase. The folder and other games remain.
If deletion fails, the game stays listed and an error is displayed.

**Delete folder** at the bottom right of an expanded folder asks for confirmation
before permanently removing the folder and all games in it from Firebase. If the
deletion fails, the folder stays listed and an error is displayed.

## Folder training

Choose **White** or **Black** in the folder's color selector when creating it.
Expand a folder and select **drill** (or select **Practise** on the home page);
training starts immediately with the folder's color at the bottom of the board.

Every account sees the example repertoire first. Guests start it with
**Practise example** in the dialog for playing against Stockfish. It
is part of the app
([example-folder.ts](./src/app/core/library/example-folder.ts)), not of the
database, and cannot be changed or deleted; changes to its game can be saved as
a copy.

- Every variation of every game is one line. Lines are shuffled and each is
  practised once per round.
- You play the folder's color; opponent moves follow the PGN automatically.
- Only recorded moves are accepted. A different move leaves the position
  unchanged and counts as a mistake, not a judgement of chess quality.
- Where a game records several moves for you, each of them is correct and the
  round continues with that variation. Later the app asks for the other one.
  Repeating a practised variation is rejected without counting a mistake.
- Game names and notation remain hidden. Legal destination dots are shown for
  the selected piece, and pieces can be clicked or dragged.
- **Hint** highlights the piece to move.
- **Show** reveals the expected SAN; **Play shown move** executes it.
- Progress, mistakes, hints, and revealed moves are counted for the round.
- **Next variation** advances after completion; **Restart round** reshuffles and
  clears scores.

Each PGN must contain at least one move for the chosen color. Invalid or
untrainable games are reported explicitly, not silently skipped.

Training never changes saved PGNs. Scores are held only in memory.

## Stockfish analysis and opponent

On the free board, analysis starts automatically and stays enabled, including
after moves and restarts.
Computer play is available only through the separate **Stockfish** entry (and
for guests). Its page (`/engine`) asks you to choose a strength level; the
board opens with **Play as White** or **Play as Black**. Guests choose in a
dialog over the board instead, where **Back** or Escape returns to the sign-in
screen. Stockfish makes the opening move when you choose Black.

The analysis area shows:

- the evaluation from White's perspective and the search depth,
- three candidate lines in SAN, numbered from the best one. Each line shows three
  half-moves, seven from 1000 px width; hover or focus a line for its first 16
  half-moves. **Next lines** shows lines 4–6, then 7–9, then the first three
  again. Its first use restarts the analysis with nine lines, which reaches less
  depth in the same time; a new position starts with three again. **Add to
  history** below the full line records it from the current position without
  leaving it, as a variation if the game already continues differently. It is not
  offered during an engine game. Saved variations are practised in training,
- an **evaluation bar** beside the board with the score underneath.

Positions of opened saved games are analysed too. During an engine game, **Analyse
position** in the game menu toggles analysis without leaving opponent mode,
including analysis on your own turn. The board is locked during engine turns.

### Strength levels

The strength slider offers levels 1–10 (default 1), each with a name and a
short description of how it plays. They are not calibrated Elo ratings. Each
level fixes the search depth and the number of best moves the engine picks from
at random:

| Level | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Search depth | 3 | 5 | 8 | 10 | 12 | 15 | 18 | 20 | 25 | 27 |
| Best moves to pick from | 10 | 9 | 8 | 7 | 6 | 5 | 4 | 3 | 2 | 1 |

A move takes at most 15 seconds. If the depth is not reached by then, the engine
plays the best move found so far without picking at random, so slower devices
face a stronger opponent at the high levels. The Skill Level is always 20.
Restarting keeps the selected strength. Analysis uses a search time of 11
seconds; a separate local worker keeps it independent of the opponent's
strength. A search that does not finish within 22 seconds is reported as an
error. Analysis never plays moves automatically and is unavailable during folder
training.

Loading and search errors are displayed with a retry option, above the board
when the analysis is hidden.

### End of a game

When an engine game ends in a win, loss, or draw, a dialog announces the result
and offers:

- **New game…** – discard the board and choose level and side again.
- **Analyse game** – turn the finished game into a navigable analysis board.
- **Save to repertoire** – not available to guests.
- **Back to menu**

Escape closes the dialog and leaves the final position on the board.

### Engine details

Stockfish.js 19.0.1 runs locally in a lazily created Web Worker. No chess
positions are sent to an engine server. The lite, single-threaded WebAssembly
build is used; cross-origin isolation headers are not required.
Angular copies only its JavaScript, WebAssembly, and GPL license from the
installed package to `stockfish/`. Serve `.js` as JavaScript and `.wasm` as
`application/wasm`, including when deploying under a base path.
After installing Stockfish or changing the Angular asset configuration, restart
the development server. An already running server may return a HTML 404 page
for the worker, which browsers report as a blocked `text/html` MIME type.

Stockfish is GPL-3.0 software. The page links to the distributed license and
the [corresponding Stockfish.js source](https://github.com/nmrugg/stockfish.js/tree/v19.0.1).
Preserve these notices and comply with the GPL distribution/source requirements
when deploying or redistributing the engine.

## Current limitations

- No online multiplayer or chess clock.
- Unsaved games and training rounds reset on reload or logout.
- No PGN file import/export interface (PGN text can be pasted and copied, and is saved to
  the repertoire) or folder renaming.
- No alternative-move evaluation in training; only saved moves are accepted.
- Opening names and the legal pages' English drafts are not machine-translated;
  the German legal texts need legal review.

## Deployment and legal notices

The login, sign-up and signed-in menu provide links to the legal pages. There
is no shared legal footer in the game or guest views.

Build with `npm run build` and upload the **entire contents** of
`dist/grimoire/browser/` to the web root of `grimoire.julian-hergert.de`
(the app expects to live at `/`). The build includes
[public/.htaccess](./public/.htaccess) for Apache hosts such as ALL-INKL. It:

- redirects HTTP to HTTPS and `www.` to the address without it (the Firebase API
  key refuses sign-in requests from `www.`),
- returns `index.html` for client routes like `/impressum` and `/datenschutz`
  (requests with a file extension are not rewritten, so a missing file is a
  real 404),
- sets the `application/wasm` MIME type Stockfish needs,
- enables compression and caching (hashed build files are cached for a year,
  `index.html` and `openings.json` are always revalidated),
- adds basic security headers (`nosniff`, no framing, referrer policy, HSTS for
  180 days).

`.htaccess` is a hidden file: enable hidden files in the FTP client or it will
not be uploaded. Without it, direct visits to `/impressum` return a 404 and the
engine fails to load. After the upload, check that `/impressum` opens directly,
that `/stockfish/stockfish-19-lite-single.wasm` is served as
`application/wasm`, and that the web host allows `.htaccess` overrides
(`AllowOverride`). The headers need `mod_headers`; the other rules fall back
silently if a module is missing. No Content-Security-Policy is set yet.
On a host other than Apache, replicate these rules in its own configuration.

The public legal pages in [legal.html](./src/app/features/legal/legal.html) are
**unfinished, legally unreviewed English translations**, not a guarantee of legal compliance.
Do not publish them as final notices.

Before public operation:

- Replace all bracketed placeholders and verify operator/contact information.
- Confirm hosting arrangements, logs, retention, Google contractual entities,
  international transfers, processing agreements, legal bases, and browser storage.
- Obtain appropriate legal review.
- Complete and verify the Firebase security configuration and deployed rules.
- Artwork and licenses: the chess piece SVGs in `public/img/chess-pieces/` were
  extracted from `public/img/Chess_Pieces_Sprite.svg`, which is
  [Chess Pieces Sprite.svg](https://commons.wikimedia.org/wiki/File:Chess_Pieces_Sprite.svg)
  on Wikimedia Commons (pieces originally by Cburnett, CC BY-SA 3.0). The
  attribution is on the legal notice page. The login background and the icons
  in `public/img/` and `public/icon/` were created with ChatGPT (OpenAI), whose terms
  assign the rights in the output to the user. Keep a private record of the tool and
  plan, the creation date, the prompts if available, and the terms in force at the time.

Account data is retained until account deletion, without automatic inactivity
deletion. When signed in, **Settings > Delete account** in the sidebar requires confirmation
using the current password. After Firebase reauthentication, a single database
update removes `/users/{uid}`, its `/usernames/{lowercase-username}` reservation,
and `/gameLibrary/{uid}`, then the Firebase Auth
account is deleted. These operations are not atomic across services: if Auth
deletion fails, the already deleted games cannot be restored; an explicit error
asks the user to retry or contact support. Database deletion failures leave the
Auth account intact. Signing out deletes none of these records. Provider logs
and backup retention require separate verification. Test the flow against
deployed Firebase rules with a disposable account before launch.

### Backend

Accounts and games are reached through two interfaces, so that the provider can
be exchanged:

| What the app can do | What a provider has to offer | Firebase |
| --- | --- | --- |
| [auth.ts](./src/app/core/auth/auth.ts) | [auth-backend.ts](./src/app/core/auth/auth-backend.ts) | [firebase-auth.ts](./src/app/core/auth/firebase-auth.ts) |
| [game-library.ts](./src/app/core/library/game-library.ts) | [library-backend.ts](./src/app/core/library/library-backend.ts) | [firebase-library.ts](./src/app/core/library/firebase-library.ts) |

[backend.providers.ts](./src/app/core/backend.providers.ts) chooses the
implementations. Another provider implements the two interfaces and reports
known failures as [AppError](./src/app/core/app-error.ts). Only the Firebase
files may import Firebase.

## Project map

HTML templates use the Angular parser and formatting rules in `.prettierrc`.
Repeated view conditions use local `@let` bindings; gameplay and engine logic
remain in their components and sessions. The app layout keeps the open board
mounted and only hides it (`[hidden]`) while another page is shown. The custom button
uses its external template to project content into the existing native button.
Dialogs use the native `<dialog>` element opened with `showModal()`.

To add a page: create it in its folder under `src/app/features/`, add its route to
[app-pages.routes.ts](./src/app/app-pages.routes.ts) and a sidebar entry to
the app layout.

The source is sorted by purpose: `core/` holds the logic behind the pages,
`layout/` the frame around the pages, `features/` one folder per area, and
`shared/` only what several areas use. Recurring colors are CSS variables in
[styles.scss](./src/styles.scss).

| Location | Responsibility |
| --- | --- |
| [core/auth/](./src/app/core/auth/) | Accounts and the signed-in session |
| [core/library/](./src/app/core/library/) | Folders and saved games |
| [core/services/](./src/app/core/services/) | Board color themes and the shared state of the signed-in pages |
| [core/i18n/](./src/app/core/i18n/) | Language service, translate pipe, and German texts |
| [layout/root-page/](./src/app/layout/root-page/) | Root page with the background image |
| [layout/app-shell/](./src/app/layout/app-shell/) | Switching between login, guest board, and the signed-in app |
| [layout/app-layout/](./src/app/layout/app-layout/) | Sidebar, page frame, and the open board |
| [features/about/](./src/app/features/about/) | About page |
| [features/auth/](./src/app/features/auth/) | Sign-in and registration form, settings page with account deletion |
| [features/home/](./src/app/features/home/) | Home page and its folder list with direct training start |
| [features/library/](./src/app/features/library/) | Repertoire page: folder browser, save forms, and deletion confirmation |
| [features/board/play-ground/](./src/app/features/board/play-ground/) | Coordinates the board, its panels, and the dialogs |
| [features/board/sessions/](./src/app/features/board/sessions/) | Game and training state: move tree, legal moves, comments, PGN, outcome |
| [features/board/](./src/app/features/board/) | One folder per part: chessboard, game menu, move history, Stockfish panel, training panel, dialogs |
| [features/legal/](./src/app/features/legal/) | Public legal page drafts |
| [shared/](./src/app/shared/) | Buttons, language switcher, legal footer, and the about text and dialog |
| [public/img/chess-pieces/](./public/img/chess-pieces/) | One transparent SVG per piece and color |
| [database.rules.json](./database.rules.json) | Realtime Database access and validation rules |
| [scripts/](./scripts/) | Opening data update and username migration/rule-test helpers |
