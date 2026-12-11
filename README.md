# austinkurpuis.com

The source of [austinkurpuis.com](https://austinkurpuis.com/): one static page, no framework and no build step.

- `public/index.html`: the page
- `public/assets/site.css`, `public/assets/site.js`: styles, the hero's dot field, and the talk previews
- `public/projects/`, `public/speaking/`: redirects from the old site's URLs to `/#projects` and `/#talks`
- `public/CNAME`: the custom domain. It ships with every deploy; without it GitHub Pages drops the domain

## Develop

```sh
npm install
npm start
```

## Deploy

A push to `master` deploys `public/` to GitHub Pages (`.github/workflows/pages.yml`).

The Pages settings and the `austinkurpuis.com` DNS records live in the homelab repo: the repo's Pages config in `terraform/github/repos/austinkurpuis.com.yaml`, and the records as `DNSEndpoint`s for external-dns.
