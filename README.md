# austinkurpuis.com

The source of [austinkurpuis.com](https://austinkurpuis.com/): one static page, no framework and no build step.

- `public/index.html`: the page
- `public/assets/site.css`, `public/assets/site.js`: styles, the hero's terrain, and rows that slide in on scroll
- `public/assets/moon.bin`: the hero's ground, a patch of the Moon's equator east of Tranquility Base (128×160 heights, 8-bit). The camera slowly circles a round field of it, and a simulated quantum computer finds the field's lowest point with Dürr–Høyer minimum finding (Grover's algorithm with a falling threshold, drawn as water). Then the circle's centre moves to the minimum. Rebuild it from NASA's LOLA elevation map with `uv run --no-project --with numpy python scripts/moon.py`
- `public/projects/`: notable projects, then smaller ones
- `public/speaking/`: redirect from the old site's URL to `/#talks`
- `public/assets/brand/`, `public/favicon.*`, `public/apple-touch-icon.png`: copied from `logos/` (`ak-logo-dark.svg`, `favicon.svg`, `favicon.ico`, `ak-icon-dark-180.png`, and `ak-logo-dark-background-1024.png` as `og.png`). In `ak-logo.svg` the K's mask is flattened into plain shapes (cut-outs painted in the background colour), because Safari on iOS renders masked SVG in an `<img>` blurry
- `logos/`: the AK logo and icon package, with its colour guide in `logos/README.txt`. The site's palette comes from it
- `public/CNAME`: the custom domain. It ships with every deploy; without it GitHub Pages drops the domain

## Develop

```sh
npm run dev
```

Serves `public/` at http://localhost:4000 with live reload: a CSS change swaps
the stylesheet in place, anything else reloads the page. It needs only Node,
no `npm install`. `PORT=5000 npm run dev` picks another port.

## Deploy

A push to `master` deploys `public/` to GitHub Pages (`.github/workflows/pages.yml`).

The Pages settings and the `austinkurpuis.com` DNS records live in the homelab repo: the repo's Pages config in `terraform/github/repos/austinkurpuis.com.yaml`, and the records as `DNSEndpoint`s for external-dns.
