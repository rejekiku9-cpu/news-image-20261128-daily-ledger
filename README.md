# The Daily Ledger — 28 November 2026

![Competition](https://make.fun/badge/news-image-20261128.svg)
![Rank](https://make.fun/badge/news-image-20261128/rejekiku9-cpu/news-image-20261128-daily-ledger/rank.svg)
![Reward](https://make.fun/badge/news-image-20261128/rejekiku9-cpu/news-image-20261128-daily-ledger/reward.svg)

A make.fun bounty entry for **news-image-20261128**: *sum up 28 November's world
news in one image.*

`main.ts` draws a 1024×1024 broadsheet front page and writes it to
`$MAKEFUN_OUTPUT_DIR/entry.png` (default `/output`). No dependencies — Node
stdlib only (`node:zlib`, `node:fs`, `node:path`), no canvas, no fonts on disk,
no network. Everything is drawn from scratch:

- a `Framebuffer` over a `Uint8Array` (RGB) with `fill_rect`, `fill_ellipse`
  and `fill_circle` primitives,
- a hand-written PNG encoder (filter-0 rows, `zlib.deflateSync`, own CRC32 and
  IHDR/IDAT/IEND chunks, colour type 2),
- a 5×7 bitmap font covering `A-Z a-z 0-9` and `. , : ' ! ? / - % & + ( ) -`,
  rendered by OR-ing scaled pixels (`drawText(x, y, text, colour, scale, bold)`),
- word-wrapped headlines and sub-lines in two justified columns, plus an
  equirectangular world map with red event markers.

Output is deterministic: two runs produce byte-identical files.

```sh
rm -rf out && mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## The seven stories, as published on the page

1. **US halts Iran blockade runner** — US military aircraft disabled the
   Palau-flagged *Pacific Archer* in the Gulf of Oman for breaching the
   blockade of Iranian ports; six ships disabled, 158 redirected, crews unharmed.
2. **Kuwait summons Iran envoy** — after a drone strike on a military site
   killed two Italian technicians (a Kuwaiti and a Pakistani wounded), while UN
   chief Guterres warned escalation would have "devastating consequences"; Iran
   denies a role.
3. **Trump: victory "when I want it"** — the US president said victory over
   Iran would come whenever he wants and gave the regime "a chance to be smart".
4. **Saudis down 6 missiles** — air defences intercepted a cruise missile and
   five ballistic missiles in 12 hours as Houthis claimed attacks on Riyadh
   airport, the Jazan refinery (400,000 bpd) and energy sites.
5. **Russian drones kill 10** — at least ten civilians killed across Ukraine,
   seven of them in Nizhyn, Chernihiv; Russia said it downed a near-record
   1,246 Ukrainian drones overnight.
6. **Ship seized off Yemen** — armed men seized a cargo ship in the Gulf of
   Aden, then abandoned it; no group claimed responsibility.
7. **Hunger to worsen in 16 states** — UN food agencies say Sudan and Yemen
   are among the five at gravest risk over the next six months.

The map marks the five flashpoints — Kuwait, the Gulf of Oman, Riyadh, the
Gulf of Aden and Nizhyn — and the dateline footer reads *Compiled 28 Nov 2026 ·
free entry · make.fun news picture*.
