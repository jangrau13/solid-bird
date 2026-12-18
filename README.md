# bird

Live: https://jangrau13.github.io/solid-bird/

A microblog that stores every post in your own [Solid](https://solidproject.org/) pod. The page has no backend: it reads and writes pods directly from the browser.

Sister app: [ping-pong](https://jangrau13.github.io/solid-ping-pong/) (short videos). Both apps use the same ActivityStreams 2 vocabulary, so bird shows ping-pong videos and ping-pong shows bird posts.

## How it works

- Sign in with your Solid pod provider (default: `https://wiser-solid-xi.interactions.ics.unisg.ch/`).
- Posts are `as:Note` resources in `solid-bird/public/posts.ttl` (everyone) or `solid-bird/posts.ttl` (followers only).
- Follow sends an `as:Follow` to the other person's `ldp:inbox` and adds `foaf:knows` to your profile. Accepting a request adds the sender to `social/followers.ttl` and to the access control of your posts.
- The home feed is a single [Comunica](https://comunica.dev/) link-traversal query starting at your WebID. It follows `foaf:knows` 2 hops and finds posts through each person's public type index. Friends of friends show up with their public posts.
- "Your pod" lists every write the app made, with links to the raw Turtle documents.

## Run locally

```bash
npm install
npm run dev
npm test
```

Pushing to `main` deploys to GitHub Pages via `.github/workflows/pages.yml`.
