# Jiraffe 1.1

## English

Jiraffe is a web application for building hierarchical views of Jira issues with flexible multi-level filters, JQL query debugging, and Excel export.

The application helps organize work items based on dependencies and links, then converts the resulting issue tree into a convenient report.

### Key Features

- Create, save, rename, clone, and delete named JQL queries.
- Configure the project and limit the number of returned issues.
- Build a multi-level issue hierarchy.
- Build each subsequent level based on links to parent issues.
- Configure individual filters for every level:
  - issue name;
  - issue type;
  - status;
  - sprint;
  - creator;
  - assignee;
  - reporter;
  - Jira link type.
- Support epic view modes:
  - linked issues and child items;
  - child items;
  - linked issues.
- Display results as an expandable tree.
- View a selected issue's key, type, status, sprint, and other properties.
- View comments and add new comments.
- Copy the issue link and open the issue directly in Jira.
- Export the completed tree to `jiraffe-export.xlsx`.
- Configure export format using individual cells or a single-cell template.
- Support light and dark themes.
- Provide a Demo mode that uses previously saved API responses.

### Query and Search Management

Queries are stored in MongoDB and available in the list on the left side of the main workspace.

The query form allows you to:

- enter a JQL criterion;
- select a project;
- configure the issue limit;
- add multiple hierarchy levels;
- run the search;
- stop execution or wait for completion;
- save changes to an existing query or create a copy.

Search runs asynchronously with progress tracking and timeout support.

### Excel Export

The export creates a hierarchical table while preserving each issue's nesting level as a column position.

The following fields are available for export:

- issue key;
- issue type;
- status;
- sprints;
- story points;
- tag from the summary;
- summary;
- creator login and name;
- assignee login and name;
- reporter login and name.

You can select a set of individual fields or configure one combined template using placeholders such as `{key}`, `{summary}`, `{status}`, and other available placeholders.

### Demo Mode

The application includes a demonstration mode that does not access the real Jira instance.

To collect recordings, start the API with `DEMO_RECORDING_ENABLED=true`. Responses are stored in MongoDB in the `demo-responses` collection under a SHA-256 key generated from the HTTP method, path, request parameters, and request body.

In Demo mode, missing recordings return `404` instead of forwarding the request to Jira. The Jira password is not stored in the recorded settings response.

### Technology Stack

- React 19;
- Vite 8;
- Redux Toolkit;
- React Icons;
- Axios;
- Express 5;
- MongoDB and Mongoose;
- Jira REST API 2 and Jira Agile REST API;
- `xlsx` for generating Excel files;
- modern JavaScript with ES modules.

### Requirements

The application requires:

- Node.js with support for modern JavaScript and ES modules;
- MongoDB or MongoDB Atlas;
- access to a Jira server;
- a Jira account with permission to read issue data and comments;
- permission to modify issues when adding comments.

Jira, project, board, team, timeout, theme, and Demo mode settings are stored in MongoDB.

### Development

```powershell
npm install
npm run dev
node api/server.js
```

The interface is started by the Vite server and calls the local API at:

```text
http://localhost:3010/
```

### Production Build

```powershell
npm run build
npm run preview
```
---

## Русский
Jiraffe — веб-приложение для построения иерархических представлений Jira-задач с гибкими многоуровневыми фильтрами, отладкой JQL-запросов и экспортом результатов в Excel.

Приложение помогает организовать рабочие элементы по зависимостям и связям, а затем преобразовать полученное дерево задач в удобный отчет.

### Основные возможности

- Создание, сохранение, переименование, клонирование и удаление именованных JQL-запросов.
- Настройка проекта и ограничения количества возвращаемых задач.
- Формирование многоуровневого дерева рабочих элементов.
- Построение следующего уровня на основе связей с родительскими задачами.
- Настройка отдельных фильтров для каждого уровня:
  - названия задач;
  - типа рабочего элемента;
  - статуса;
  - спринта;
  - автора;
  - исполнителя;
  - наблюдателя;
  - типа связи Jira.
- Поддержка режимов просмотра эпиков:
  - связанные задачи и дочерние элементы;
  - дочерние элементы;
  - связанные задачи.
- Отображение результатов в виде развертываемого дерева.
- Просмотр ключа, типа, статуса, спринта и иных свойств выбранной задачи.
- Просмотр комментариев и добавление новых комментариев.
- Копирование ссылки на задачу и открытие задачи непосредственно в Jira.
- Экспорт завершенного дерева в файл `jiraffe-export.xlsx`.
- Настраиваемый формат экспорта с отдельными ячейками или шаблоном одной ячейки.
- Поддержка светлой и темной темы.
- Отдельный Demo-режим для работы с заранее сохраненными ответами API.

### Управление запросами и поиском

Запросы сохраняются в MongoDB и доступны в списке слева от основной рабочей области.

Форма запроса позволяет:

- задать JQL-критерий;
- выбрать проект;
- настроить лимит задач;
- добавить несколько уровней иерархии;
- выполнить поиск;
- остановить выполнение или дождаться завершения;
- сохранить изменения в существующий запрос или создать копию.

Поиск выполняется асинхронно с отслеживанием прогресса и поддержкой таймаута.

### Экспорт в Excel

Экспорт формирует иерархическую таблицу, сохраняя уровень вложенности рабочей задачи в позицию столбца.

Для экспорта доступны поля:

- ключ задачи;
- тип;
- статус;
- спринты;
- story points;
- тег из названия;
- название;
- логин и имя автора;
- логин и имя исполнителя;
- логин и имя наблюдателя.

Можно выбрать набор отдельных полей или задать один объединенный шаблон с подстановками вида `{key}`, `{summary}`, `{status}` и других доступных шаблонов.

### Demo-режим

В приложении предусмотрен режим демонстрации, не обращающийся к реальной Jira.

Для сбора записей запускается API с переменной `DEMO_RECORDING_ENABLED=true`. Ответы сохраняются в MongoDB в коллекции `demo-responses` под ключом SHA-256 от метода, пути, параметров запроса и тела запроса.

В Demo-режиме отсутствующие записи завершаются ошибкой `404` вместо передачи запроса в Jira. Пароль Jira не сохраняется в записи ответа настроек.

### Технологический стек

- React 19;
- Vite 8;
- Redux Toolkit;
- React Icons;
- Axios;
- Express 5;
- MongoDB и Mongoose;
- Jira REST API 2 и Jira Agile REST API;
- библиотека `xlsx` для формирования файлов Excel;
- современный JavaScript с ES-модулями.

### Требования

Для работы приложения необходимы:

- Node.js с поддержкой современного JavaScript и ES-модулей;
- MongoDB или MongoDB Atlas;
- доступный сервер Jira;
- учетная запись Jira с правами на чтение данных и получение комментариев;
- при использовании записи комментариев — соответствующие права на изменение задач.

Настройки Jira, проекта, доски, команды, таймаута, темы и Demo-режима сохраняются в MongoDB.

### Запуск в режиме разработки

```powershell
npm install
npm run dev
node api/server.js
```

Интерфейс запускается Vite-сервером и обращается к локальному API по адресу:

```text
http://localhost:3010/
```

### Сборка production-версии

```powershell
npm run build
npm run preview
```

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
