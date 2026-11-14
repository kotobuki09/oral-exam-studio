# Contributing

Oral Exam Studio is a local-first oral examination tool for instructors. The public repository contains a synthetic demo bank only. Do not contribute real rosters, grades, or private examination questions.

## Run locally

Use Node.js 18 or newer. From the repository root, run:

```sh
npm test
npm run build
npm start
```

The local server is available at `http://localhost:8765`. To open the synthetic demo, use `http://localhost:8765/?demo=1`.

## Coding rules

- Do not add runtime dependencies.
- Keep the projector display answer-free.
- Never commit real student data, grades, or a private question bank.
- Add or update tests for behavior changes.

## Commit messages

Use a short scope and imperative description, for example:

```text
feat(import): validate question rows
fix(projector): keep answers out of display
```

## Pull request checklist

- [ ] Explain the change and its user impact.
- [ ] Add or update tests for behavior changes.
- [ ] Run `npm test` and `npm run build`.
- [ ] Confirm no personal or confidential data is included.
- [ ] Include screenshots for user-interface changes.
