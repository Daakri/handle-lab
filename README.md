# handle.lab

Free, non-profit username generator. It builds short, pronounceable handles and only shows those that still look available.
Twitch and GitHub are supported for now. The interface is available in English and French.

## Run locally

```
npm install
npm run dev
```

## API keys (optional, free)

Copy `.env.example` to `.env` and fill in:

- `TWITCH_CLIENT_ID` / `TWITCH_CLIENT_SECRET`: create an app on https://dev.twitch.tv/console/apps.
  Without them, Twitch is checked through its public pages, where a banned or deleted account may appear available.
- `GITHUB_TOKEN`: a personal token with no permissions, from https://github.com/settings/tokens.

## Deploy

Import the repository in Vercel: the adapter is already configured. The page is static, only `/api/check` runs on the server.
Add the same variables in Settings > Environment Variables if you use API keys.

## Structure

- `src/lib/generator.ts`: name generation.
- `src/lib/check/`: Twitch and GitHub checks.
- `src/pages/api/check.ts`: server route, up to 25 names per call.
- `src/scripts/pseudos.ts`: search, history and favorites.
- `src/scripts/i18n.ts`: English translations.
