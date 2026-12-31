# Morning departures

Public live dashboard with eight transport cards. The web and TV views refresh every 55 seconds while visible and when returning to the tab. All displayed times use Europe/London.

- Loughborough Junction: National Rail's live board, split by Sutton destination (CRS SUO) versus other destinations.
- Brixton: Victoria status and records explicitly marked northbound by TfL’s platform/direction fields. Arrival records are included; destination Brixton is not an exclusion. Platform direction takes priority over a conflicting direction field. A healthy feed without northbound records displays “Awaiting northbound predictions”.
- Denmark Hill: National Rail's live London Overground services to Dalston / Highbury, excluding Clapham Junction and other rail operators.
- Farringdon: Circle, Hammersmith & City and Metropolitan status and predictions, with a direction filter.
- Elephant & Castle: Northern and Bakerloo status and predictions, excluding terminating trains. Both official station boards are fetched because the unselected station page only lists line choices.
- Pomfret Road F: TfL Countdown SMS code 71803, corresponding to NaPTAN 490011090E.
- Loughborough Junction Station B: TfL Countdown SMS code 48133, corresponding to NaPTAN 490011090S.

The webpage loads fixed same-origin `/api/` feeds first. The server uses public National Rail boards, the official TfL Countdown service and the JSON published within TfL's station/status pages. These sources avoid dependence on the hosting provider's shared Unified API quota. A direct credential-free TfL browser connection remains a fallback when a server feed fails. Optional production `TFL_APP_KEY` is used only for the Unified API fallback. No API credentials appear in browser code.

The two bus stops share one Countdown fetch within a refresh. Public source data caches for 50 seconds, below the dashboard's 55-second interval. Feed failures retain the last response with a warning; source timestamps over two minutes old are marked stale. Page-format changes fail explicitly and can fall back to the Unified API. Future planned closures are excluded from current line-status rendering.

TV requests handle aborts and synchronous failures, and have a watchdog so an interrupted request cannot leave a feed permanently pending. Tests cover aborted and missing network callbacks, eastbound filtering, terminal arrivals, stop-code separation and 55-second timing.

Run `npm test` and `npm run build`. Deploy `dist/server/index.js` with `.openai/hosting.json`. `npm run dev` uses the Cloud computer's curl proxy transport locally; production uses native Worker fetch.

## TV and display views

`/tv` is a 1920×1080 design scaled proportionally to 720p, Full HD, 4K or other viewports, letterboxed when necessary. It keeps all eight cards on screen with 2.5% horizontal and 3.3% vertical safe margins. Use the TV's 16:9 / Fit to Screen setting and 100% browser zoom. Controls appear on focus or hover; F and R are fullscreen and refresh shortcuts.

`/display` is a general web-player view with controls hidden. Its ES5 JavaScript uses XMLHttpRequest and prefixed transforms, without fetch, Promise, AbortController or CSS Grid requirements.

DR.Display is the image/video-only Apple TV app at https://apps.apple.com/gb/app/dr-display/id6447474520. Its separate numbered PNG feed is implemented in `/workspace/sites/morning-display-feed`. It is public without a password at the user's request. Every image GET waits for a data-refresh attempt before rendering the PNG. Leave the app's reload setting at its one-minute minimum; the browser image preview refreshes every 55 seconds.
