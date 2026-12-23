# Orbit AI

Orbit AI is a study assistant for students. It is being rebuilt from scratch, one small feature at a time.
Today it is a single page: nobody can log in, chat or upload yet.

## Run it

You need Node.js 22.

```bash
npm ci
npm run dev
```

Open http://localhost:3000. No `.env.local` is needed yet; [.env.example](.env.example) lists the names later features will use.

## Check it

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Work on it

- [AGENTS.md](AGENTS.md): the rules and how features get built, reviewed and merged.
- [docs/ENGINEERING_PROTOCOL.md](docs/ENGINEERING_PROTOCOL.md): how engineering decisions are made.
- [docs/code_review.md](docs/code_review.md): what every change is checked against.

The previous app is kept in git under the tag `old-orbit`.
