# Morning departures for DR.Display

Based on the actual [DR.Display Apple TV app](https://apps.apple.com/gb/app/dr-display/id6447474520), by Dr. Daniel Roth, which accepts sequentially named JPG/PNG/MP4 files from HTTPS directories and supports Basic authentication. It does not display live webpages. Requires an Apple TV with tvOS 16.1 or later connected to the Samsung television.

This separate image-only Site generates a genuine 1920×1080 PNG showing all eight requested transport boxes. Every image GET completes a data-refresh attempt, then renders and returns a new PNG. Simultaneous image requests share the same refresh; a previous frame is not reused on subsequent GETs. The image is stamped with its generation time. Errors and stale source times are visible on the image. Brixton uses TfL’s northbound platform/direction labels without excluding arrival records, Denmark Hill is eastbound only, and Loughborough Junction is split into Sutton and other trains.

## DR.Display settings

- Server directory: `https://morning-departures-image-feed.raelone.chatgpt.site/dr-display/`
- Image: `1.png`; one image in the sequence.
- Image format: PNG, if the app asks for an extension.
- DR.Display server reload: one minute, its minimum interval. The browser preview refreshes every 55 seconds.
- Username and password: leave both blank. No sign-in is required.
- Apple TV: Settings → Apps → DR.Display. Set the Samsung picture to 16:9 / Fit to Screen.

Both the TV dashboard and this separate image Site are public at the user’s request. The image application does not require Basic authentication or a ChatGPT session. All routes are read-only.

## Data and runtime

The Worker uses HTTP requests and pure JavaScript PNG/font rendering. Preferred sources are National Rail's published boards, TfL Countdown for buses, and the data published within TfL station/status pages. This avoids dependence on shared Unified API server quotas. An optional `TFL_APP_KEY` enables the Unified API fallback if a preferred source is unavailable. Failures and stale data are labelled on the frame. Public source data is cached for at most 50 seconds, below the web preview's 55-second refresh and DR.Display's 60-second minimum.

Every PNG response includes `X-Data-Refreshed-At`, `X-Image-Generated-At` and `X-Feed-Status`. These describe the actual frame and its refresh, rather than the state of a potentially different server isolate. HEAD requests check image availability without a second source refresh. Responses disable downstream image caching. No secrets are stored in source or emitted to logs.

`npm ci --cache /workspace/.cache/npm`; `npm test`; `npm run build`. `node scripts/preview.mjs` produces a local snapshot with fresh source data for review. `dist/server/index.js` is the self-contained deployable Worker. The font is DejaVu Sans; its license is in `assets/FONT-LICENSE.txt`.
