# VisionNav AI

VisionNav AI is a Next.js 16 web app prototype for accessible, audio-first indoor navigation.
It simulates a flow where a user:

1. Chooses start and destination places
2. Selects guidance mode
3. Follows spoken step-by-step navigation
4. Receives camera-based obstacle warnings
5. Reaches an arrival screen or opens emergency help

This repository is currently a polished demo/prototype, not a production safety system.

## What This App Does

- Accessibility-first narrative and UI focused on visually impaired mobility
- Place search using OpenStreetMap Nominatim API (India-focused query)
- Route geometry and turn steps from OSRM demo routing API
- Real-time-ish guidance simulation with:
	- speech synthesis instructions
	- synthetic audio chimes for step/obstacle/arrival events
	- progress, confidence, and step transitions
- Camera feed picture-in-picture with lightweight luminance-change obstacle heuristic
- SOS screen with emergency action choices (UI simulation)

## Tech Stack

- Framework: Next.js 16.2.4 (App Router)
- Runtime: React 19.2.4
- Language: TypeScript (strict mode enabled)
- Styling: Tailwind CSS 4 + custom CSS variables/animations
- Motion: Framer Motion
- Icons: Lucide React
- Mapping: MapLibre GL

External services used directly from the browser:

- Nominatim geocoding: https://nominatim.openstreetmap.org/search
- OSRM route API: https://router.project-osrm.org/route/v1/driving
- Map style tiles: https://tiles.openfreemap.org/styles/liberty

## Project Structure

```text
app/
	layout.tsx              Root metadata + global layout wrapper
	globals.css             Theme tokens, glass styles, keyframe animations
	page.tsx                Landing page with product story and CTA
	demo/page.tsx           Place search, voice input, mode selection, map preview
	navigate/page.tsx       Main navigation experience and voice guidance loop
	arrived/page.tsx        Destination reached confirmation screen
	sos/page.tsx            Emergency actions UI

components/
	Navbar.tsx              Top navigation on landing page
	MapPreview.tsx          Read-only preview route map (demo screen)
	MapView.tsx             Main map with route, waypoint sampling, moving marker
	CameraView.tsx          Camera access + lightweight obstacle detection heuristic
```

## Route-Level Behavior

### /

- Marketing/experience page explaining problem, approach, and impact
- CTA to begin interactive demo

### /demo

- Two location inputs (From/To) with debounce search
- Optional voice-to-text input using SpeechRecognition/WebKitSpeechRecognition
- Guidance mode selection (quiet, detailed, fast)
- Embedded route preview map
- Starts navigation by passing route params via query string to /navigate

### /navigate

- Loads route steps from OSRM through MapView
- Speaks the current instruction and advances steps on a 5-second interval
- Plays different generated tones for:
	- normal step progression
	- obstacle warning
	- route completion
- Supports voice toggle and camera toggle
- Shows camera PiP overlay and reacts to obstacle callbacks
- Redirects to /arrived with destination label after completion

### /arrived

- Displays completion confirmation with animated success visuals
- Offers quick actions: navigate again, SOS, save route (UI only)

### /sos

- Shows emergency action options
- Displays success toast on trigger (currently simulated UI action)

## Core Components and Logic

### MapPreview

- Initializes a non-interactive MapLibre map
- If both points exist:
	- fetches full route from OSRM
	- draws glow + route line
	- places custom start/end markers
	- fits bounds to route

### MapView

- Fetches route with steps=true from OSRM
- Converts OSRM maneuvers to human-friendly instructions
- Sends normalized steps back to parent via onRouteReady
- Samples full route coordinates into waypoint checkpoints
- Moves a user marker along sampled waypoints as step index changes
- Recolors marker styling when obstacle flag is active

### CameraView

- Requests rear camera stream when enabled
- Draws downscaled video frame to hidden canvas
- Computes average brightness in center region and compares against smoothed baseline
- Emits obstacle detected when brightness delta threshold is exceeded

Note: this is a rough visual-change heuristic, not robust object detection.

## Voice and Audio Model

Speech:

- Uses browser SpeechSynthesis API
- Loads preferred voices in this order:
	1. en-IN
	2. en-GB
	3. en-*
	4. fallback first available voice
- Includes a one-time user-tap unlock strategy in /navigate for autoplay restrictions

Voice input (in /demo):

- Uses SpeechRecognition/webkitSpeechRecognition where supported
- If unsupported, UI shows alert fallback message

Chimes:

- Uses Web Audio API oscillators to generate synthetic tones
- Distinct patterns for step, obstacle, and arrival states

## State and Data Flow

1. User selects places in /demo
2. App navigates to /navigate with query params for coordinates and labels
3. /navigate requests route + steps via MapView
4. Steps are stored in page state
5. Interval advances instruction index and updates progress/confidence
6. CameraView emits obstacle booleans
7. Obstacle state influences spoken warnings and UI emphasis
8. Completion redirects to /arrived

## Setup and Run

Requirements:

- Node.js 20+ recommended
- npm (lockfile is included)

Install:

```bash
npm install
```

Run dev server:

```bash
npm run dev
```

Open:

- http://localhost:3000

Other scripts:

```bash
npm run build
npm run start
npm run lint
```

## Browser/Permission Notes

- Camera requires HTTPS or localhost plus user permission
- SpeechRecognition availability differs by browser (best on Chromium-based)
- Speech synthesis voice inventory depends on OS/browser installed voices
- Audio playback requires user gesture in some browsers (handled in /navigate)

## Known Limitations

- No backend; all APIs are called client-side
- No persistence for users, routes, or emergency contacts
- SOS actions are simulated and do not call real services
- Route mode selection is currently UI-only (mode does not alter routing logic)
- Camera obstacle detection is a brightness-delta heuristic, not semantic CV
- Routing and geocoding rely on public demo endpoints that may rate-limit or vary
- Designed as a demo for UX and interaction flow, not safety certification

## If You Want To Extend This

High-impact next steps:

1. Add a secure backend proxy for geocoding/routing APIs and rate control
2. Replace heuristic obstacle detection with robust on-device CV model pipeline
3. Implement real emergency workflows (trusted contacts, call, SMS, live share)
4. Add route recalculation and off-route detection logic
5. Make guidance mode affect instruction density and path strategy
6. Add telemetry, error monitoring, and offline fallback behavior

## Quick Context For Another LLM

Use this short prompt when giving the repo to another model:

"This is a Next.js 16 TypeScript prototype called VisionNav AI for audio-first navigation assistance. Main flows are / (landing), /demo (place search + voice input + mode), /navigate (OSRM route steps + speech guidance + camera obstacle heuristic), /arrived (completion), and /sos (emergency UI simulation). MapLibre renders map routes. OSRM and Nominatim are called from client side. Please analyze architecture, identify production gaps, and propose a roadmap to make it reliable and safe for real-world accessibility use."
