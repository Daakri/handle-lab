<div align="center">

<img src="public/brand/icon-192.png" width="88" alt="handle.lab logo">

# handle.lab

Free, non-profit username generator that finds short, pronounceable handles<br>and checks whether they are still available.

![Astro](https://img.shields.io/badge/Astro-7-F4BC16?style=flat-square&labelColor=14171C)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-F4BC16?style=flat-square&labelColor=14171C)
![TypeScript](https://img.shields.io/badge/TypeScript-7-F4BC16?style=flat-square&labelColor=14171C)

<img src="docs/screenshot.png" alt="handle.lab on desktop: settings on the left, available usernames in the middle, history and favorites on the right">

</div>

## How it works

1. **Choose the settings.** Length, first letter, vibe and platforms.
2. **Generate.** Each search looks for 24 usernames and shows them as they are found.
3. **Read the cards.** A yellow dot means the name looks available on that platform. A crossed-out platform means it is taken or not allowed there.
4. **Keep the good ones.** Star a name to save it, copy it, or ask for similar ones.

Twitch and GitHub are supported for now. More platforms are planned.

## Features

<img src="docs/mobile.png" width="180" align="right" alt="handle.lab on a phone">

- **Names you can say out loud**, built from syllables with no AI involved
- **3 to 6 letters**, with an optional first letter
- **5 vibes**: Mix, Soft, Punchy, Mystic and Playful
- **Twist option** for double letters and rarer ones such as q, z or y
- **Available on one platform or both**, depending on what you need
- **Similar names** generated from any suggestion
- **History and favorites** saved in your browser, with no account
- **English and French**, on desktop and mobile

<br clear="right">

## Run locally

```bash
git clone https://github.com/Daakri/handle-lab.git
cd handle-lab
npm install
npm run dev
```

Then open http://localhost:4321.

## API keys

The site works without any key. Adding free ones makes the checks more reliable: copy `.env.example` to `.env` and fill in what you have.

| Variable | Purpose | Where to get it |
| --- | --- | --- |
| `TWITCH_CLIENT_ID`<br>`TWITCH_CLIENT_SECRET` | Checks Twitch through its official API | [Twitch developer console](https://dev.twitch.tv/console/apps) |
| `GITHUB_TOKEN` | Checks GitHub through its official API | [GitHub tokens](https://github.com/settings/tokens), no permission needed |

> [!NOTE]
> Availability is an indication, not a guarantee. A banned or deleted Twitch account may appear available.

## Deploy

Import the repository in [Vercel](https://vercel.com/new). The adapter is already configured, and API keys go in the project's environment variables.

## Project structure

| Path | Role |
| --- | --- |
| `src/lib/generator.ts` | Builds the names |
| `src/lib/check/` | Checks Twitch and GitHub |
| `src/pages/api/check.ts` | Server route used by the search |
| `src/pages/index.astro` | The page |
| `src/scripts/pseudos.ts` | Search, history and favorites |
| `src/scripts/i18n.ts` | English translations |
