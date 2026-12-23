# Session goals

A [Paseo](https://paseo.sh) plugin that shows each session's goals, the current one and the progress above the message box and at the end of the chat.

![The goal list opened from the button above the message box](assets/goal-list-en.png)

See [OVERVIEW.md](OVERVIEW.md) for how it works, what it stores and its limits. 한국어 설명은 [OVERVIEW.ko.md](OVERVIEW.ko.md)에 있습니다.

## Install

```bash
paseo plugin add git:hongyongje/session-goals
```

## Develop

```bash
npm install
npm run typecheck
npm test
paseo plugin install /absolute/path/to/session-goals
```

After an edit, run `paseo plugin reload session-goals`.
