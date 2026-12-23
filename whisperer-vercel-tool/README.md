# Whisperer — Vercel tool site (standalone)

Tool only, independent from WordPress: exact Whisperer tool on purple #8C0DCE — text, upload, ready Backgrounds, Whisper images, Random phrases, sizes/drag/zoom, Hide/Show images, Generate modal with Download. No share buttons, no Copy, no count numbers in labels. No runtime external fetch/upload: all assets are local, generation runs in the browser.

## Deploy on Vercel
1. Unzip `whisperer-vercel-tool.zip`.
2. Vercel dashboard → Add New → Project → import this folder (or drag-and-drop deploy), or run `vercel` / `vercel --prod` inside the folder with the Vercel CLI.
3. Framework preset: **Other**. No build command, no output directory change (static site, root = this folder).
4. Deploy. `vercel.json` already sets clean URLs (/about, /privacy) and long cache headers for /assets.

Note: bundled whisper images make the site ~85MB. That is fine for Vercel static hosting, but the first upload/deploy takes a while.
