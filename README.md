# React + Vite

## Demo response recording

To collect responses for Demo mode, start the API with `DEMO_RECORDING_ENABLED=true` while `demoModeEnabled` is false in the application settings. The API records GET `/search`, `/search/status/:taskId`, `/settings`, `/settings/export`, `/link-types`, `/sprints`, `/queries/:id`, `/queries`, and `/issue-types` in MongoDB's `demo-responses` collection. Records are keyed by a SHA-256 hash of the HTTP method, path, query parameters, and (for search startup) request body. A unique index makes replay a direct lookup rather than a scan.

The API also records `POST /search/start` so its generated task ID can be replayed by `GET /search/status/:taskId`. Once the required requests have been collected, stop the API, unset `DEMO_RECORDING_ENABLED`, and enable Demo mode. A missing recording returns 404 instead of falling through to Jira. The recorded `GET /settings` response stores `jiraPassword` as an empty string. Existing `jira-mocks` documents are left untouched and are no longer used.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
