# Samsung TV and DR.Display setup

## Samsung browser: ready now

Open https://morning-departures-london.raelone.chatgpt.site/tv; no sign-in is required. Choose 16:9 / Fit to Screen in the TV picture settings and keep browser zoom at 100%. The page scales to HD, Full HD or 4K, keeps all eight boxes on screen and refreshes every 15 seconds. A 16:9 canvas is centred if browser controls reduce the usable area.

## DR.Display on Apple TV

The verified app is https://apps.apple.com/gb/app/dr-display/id6447474520, by Dr. Daniel Roth. It requires tvOS 16.1 or later on an Apple TV connected to the Samsung television. The app reads numbered images/videos over HTTPS, rather than opening a webpage. PNG and Basic authentication are supported according to its App Store description.

The image service is public and does not require a username, password, or ChatGPT sign-in. The 1920×1080 PNG can be fetched directly by DR.Display.

The source loader uses TfL's published station/status data and Countdown bus service, plus National Rail's boards. A dedicated TfL key is optional for the Unified API fallback.

### Refresh timing

Keep DR.Display's server reload at **one minute**, its minimum. Each image GET waits for all source-refresh attempts to complete, then creates and sends the PNG. This synchronizes image generation with that request's data update, without guessing the phase of the app's minute timer. Source caches expire within 50 seconds and the browser preview requests a new image every **15 seconds**. External source timestamps are printed on the image; failed or stale sources remain clearly labelled.

### Optional TfL fallback key

Visit https://api-portal.tfl.gov.uk/, register and activate the account from the confirmation email. Sign in, choose **Products**, subscribe to the **500 requests data plan**, then retrieve a key from **Profile**. These steps are from TfL's API portal instructions. An `app_id` is no longer required.

Keep the key out of chat. In the Codex Cloud environment editor, use **Environment variables** for a value that code must read directly; set `TFL_APP_KEY` to the key. Tell Codex when that value is available so it can copy it into the image Site's encrypted production secrets without printing them, redeploy, and recheck all feeds. HTTP-secret proxy placeholders cannot be copied to another host as real deployment credentials.

### DR.Display settings after activation

Configure the app through **Apple TV Settings → Apps → DR.Display**:

| Setting | Value |
| --- | --- |
| HTTPS server directory | `https://morning-departures-image-feed.raelone.chatgpt.site/dr-display/` |
| Image | `1.png` |
| Sequence | One image; `2.png` correctly returns 404 |
| Format | PNG, if the app asks |
| Server reload | One minute (DR.Display minimum) |
| Username | Leave blank |
| Password | Leave blank |

The image includes generation and feed-update times. It visibly reports stale or unavailable sources and filters Brixton by its northbound platform/direction labels, including arrival records. The local `research/1.png` is a layout preview snapshot, not an automatically updating file.
