# Homepage (landing page)

`/` is a static, public marketing page (`src/app/page.tsx`). It reads no session and
shows no account data. "Sign In" / "Get Started" go to `/signin`, which already
redirects signed-in users to their workspace; "Create an SLA" goes to `/slas/new`
(redirects through sign-in when needed).

## Components

| File | Contents |
|---|---|
| `src/components/landing/site-header.tsx` | Sticky header: transparent over the hero, solid after scrolling; accessible mobile menu (Esc closes, scroll lock) |
| `src/components/landing/hero.tsx` | Hero copy, CTAs, illustrated scene with floating status cards |
| `src/components/landing/sections.tsx` | Trust strip, problem, how it works, platform, use cases, example workflow, GenLayer, before/after, evidence ecosystem, control tower, roles, governance, CTA, footer |
| `src/components/landing/art.tsx` | All illustrations (inline SVG: truck, hero scene, feature art, use-case scenes, CTA backdrop) |
| `src/components/landing/motion.tsx` | Scroll reveal, hero parallax, operations video player |
| `src/components/brand.tsx` | `Logo` / `LogoMark` (used by the app sidebar, sign-in and onboarding too) |

Motion is CSS-first (`globals.css`, "Landing page motion"). With
`prefers-reduced-motion: reduce` nothing animates, content is never hidden, and the
video does not autoplay.

## Content rules

* No customer logos, testimonials, awards or usage statistics are shown.
* The "Example workflow" section and the hero status cards are illustrative and are
  labelled as such; they contain no figures presented as real data.
* The control-tower preview shows the real empty state of a new workspace.
* Legal pages (privacy policy, terms) do not exist yet and are not linked. Add them
  with text from the business before a public launch.

## Assets

| Asset | Source | Notes |
|---|---|---|
| `public/brand/fleetsla-{wordmark,lockup,mark}.png` | Supplied brand sheet (`54737FA7-….jpg`) | Background removed (colour-to-alpha), for light backgrounds |
| `public/brand/fleetsla-{wordmark,lockup}-dark.png` | Same sheet, navy card variant | For navy backgrounds |
| `src/app/icon.png`, `src/app/apple-icon.png` | Same sheet, app icon | Favicon and home-screen icon |
| `public/landing/operations.mp4` (1.06 MB) + `operations-poster.webp` | Supplied video (`EE93F178-….mp4`) | Cropped to remove the phone/browser interface, first 7.6 s, 30 fps, played forward then reversed for a seamless loop, H.264, no audio |

Rebuild the logo files with
`python scripts/assets/build_brand_assets.py <brand-sheet.jpg> <out-dir>` (Pillow + numpy).
The video was cut with ffmpeg 7.1:

```bash
F="[0:v]trim=0:7.6,setpts=PTS-STARTPTS,crop=592:760:0:240,fps=30,scale=592:760:in_range=pc:out_range=tv,format=yuv420p,split[a][b];[b]reverse,trim=start_frame=1,setpts=PTS-STARTPTS[r];[a][r]concat=n=2:v=1:a=0[v]"
ffmpeg -i source.mp4 -filter_complex "$F" -map "[v]" -an -c:v libx264 -preset slow -crf 27 -profile:v high -color_range tv -movflags +faststart operations.mp4
```

**Usage rights.** The video is a screen recording of a clip viewed on Pinterest. The
second supplied image (a Pinterest screenshot of another company's logistics site)
was used only as layout inspiration and is not shipped. Confirm you hold the rights to
publish the video clip before the site goes public; if not, replace `operations.mp4`
with licensed or self-shot footage (same path, portrait about 4:5, at most about 2 MB).

## Optional photography

Every illustration is original SVG, so no photography is required. To swap the hero
scene for a photograph later, use a licensed image of a heavy truck with a
warehouse or port backdrop, at least 1600×1333 px (6:5), exported to WebP/AVIF under
about 250 KB, with no third-party branding. Render it with `next/image` and `preload` in place
of `<HeroScene />` in `hero.tsx`, and keep the floating cards.
