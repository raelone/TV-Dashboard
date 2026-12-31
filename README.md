# Morning Dashboard

This export contains two independently deployable services. The main site works on its own. Use this guide for the export. The original project notes are also included in each folder.

## Run on a Mac

Install Node.js 24 with npm. Unzip the archive, open Terminal, type `cd `, drag the extracted MorningDashboard folder into Terminal and press Return. Run the following command from that folder.

```sh
node serve.mjs
```

Open http://localhost:3000/ for the dashboard or http://localhost:3000/tv for the TV view. The TV route also accepts /display. Press Control-C to stop. The included Node adapter runs the prebuilt server, including the /api/ routes and /weather.svg. No npm install is needed for the main dashboard. The companion must be built first (see below).

For the optional companion service, open another Terminal in the same folder and run `node serve.mjs feed`. Open http://localhost:3001/app for the layered viewer, /app/data.json for data or /dr-display/1.png for the image. Live predictions need internet access. Individual upstream services may be closed, delayed or rate limited.

## Source and rebuilding

The main project is morning-departures (981279b). Edit app.html and tv.html for markup, inline CSS and client scripts. The worker directory contains the API and weather logic. The morning-display-feed project (ffa827c) contains the viewer, feed, PNG renderer, font and licence. Run from the export root after editing, then restart the affected server.

```sh
(cd morning-departures && npm test && npm run build)
(cd morning-display-feed && npm ci && npm test && npm run build)
```

The main project has no npm dependencies or original lockfile. Its npm run dev command uses a separate development server and curl. Use serve.mjs with the rebuilt bundle for production route parity. Both builds generate dist/server/index.js and copy the hosting metadata. All tracked project files are included. Git history, installed dependencies, research scratch files and redundant deployment archives are excluded.

## Settings and credentials

* No passwords or API keys are required for anonymous access. No credentials are bundled. TFL_APP_KEY is optional for TfL Unified API fallback requests. Set it as a server secret on each service if you have a TfL subscription. For local use put TFL_APP_KEY= followed by your value in an untracked file outside the project and run `node --env-file=/path/to/private.env serve.mjs`. Append feed for the companion. Never put it in HTML or commit the file.
* HOST defaults to 127.0.0.1 and PORT defaults to 3000 or 3001 in serve.mjs. London time and the stations are configured in source.
* The companion falls back to the main dashboard through the `DASHBOARD` service binding in its wrangler.jsonc. Run locally, it has no fallback.
* Each .openai/hosting.json identifies the original Sites project. These IDs grant no access. For new Sites projects use the new IDs before rebuilding. The sync-source scripts are original hosting helpers and are unnecessary for local use or Node hosting.

## Deploy to Cloudflare Workers

Connect this repository twice in Workers Builds, main dashboard first. Each uses build command `npm run build` and deploy command `npx wrangler deploy`.

| Worker name | Root directory |
| --- | --- |
| morning-dashboard | morning-departures |
| morning-display-feed | morning-display-feed |

The companion's build output is not committed. Build it before running it locally.

## Deploy elsewhere

On a Node 24 web host, upload the extracted root including both dist directories and serve.mjs. Set HOST to 0.0.0.0 and use the provider's PORT. Start the main service with `node serve.mjs`. Enable HTTPS, allow outbound HTTPS, and check / and /tv. Use a second service with the same root and `node serve.mjs feed` if needed. Give each its own origin and route all paths to the corresponding process. Disable proxy caching for live responses and allow enough time for upstream requests. These endpoints are public by default. Use host-level rate limits to manage traffic.

Alternatively deploy each dist/server/index.js as a separate ES module Worker with a default fetch handler on a compatible host. Bind optional secrets through the host. PNG rendering may need a higher CPU allowance. Static-only hosting cannot run the live APIs. For ChatGPT Sites, supply each source folder to an authorised Sites session and specify whether to create new sites or update existing ones.

After deployment verify /api/rail on the main origin and /app/data.json and /dr-display/1.png on the companion. Update any TV bookmarks and DR.Display server settings to use your new origins.
