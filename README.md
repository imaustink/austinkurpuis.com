# austinkurpuis.com

The source of [austinkurpuis.com](https://austinkurpuis.com/): one static page, no framework and no build step.

- `public/index.html`: the page
- `public/assets/site.css`, `public/assets/site.js`: styles and the hero's dot field
- `public/projects/`: notable projects, then smaller ones
- `public/speaking/`: redirect from the old site's URL to `/#talks`
- `public/CNAME`: the custom domain. It ships with every deploy; without it GitHub Pages drops the domain

## Develop

```sh
npm install
npm start
```

## Deploy

A push to `master` deploys `public/` to GitHub Pages (`.github/workflows/pages.yml`).

The Pages settings and the `austinkurpuis.com` DNS records live in the homelab repo: the repo's Pages config in `terraform/github/repos/austinkurpuis.com.yaml`, and the records as `DNSEndpoint`s for external-dns.
