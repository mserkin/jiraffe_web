import express from "express";
import { connect, Schema, model } from "mongoose";
import cors from "cors";
import { randomUUID } from "node:crypto";
import { MONGO_LOGIN, MONGO_PASSWORD } from "./credits.js";
import JiraClient from "./jira_client.js";
import { v4 as uuidv4 } from 'uuid'; // Установите через npm i uuid для генерации ID задач
import { count } from "node:console";

// Хранилище для фоновых задач
const activeTasks = new Map();
const app = express();
app.use(cors());
app.use(express.json());

const PORT = 3010;

// 1. Подключаемся к MongoDB (к базе данных 'apps')
connect(
    `mongodb+srv://${MONGO_LOGIN}:${MONGO_PASSWORD}@cluster0.uvazvte.mongodb.net/jiraffe`,
    //    'mongodb://127.0.0.1:27017/apps'
)
    .then(() => console.log("Успешно подключились к MongoDB!"))
    .catch((err) => console.error("Ошибка подключения к базе:", err));



const StatusDescriptor = new Schema({
    issueType: String,
    statusId: String
}, { _id: false })

const LevelFilterSchema = new Schema({
    summaryFilter: String,
    issueTypeFilter: [String],
    statusFilter: [StatusDescriptor],
    sprintFilter: [Number],
    creatorLoginFilter: [String],
    assigneeLoginFilter: [String],
    reporterLoginFilter: [String],
    linkTypeFilter: [String],
}, { _id: false });

const CustomFilterSchema = new Schema ({
    name: String,
    value: String
}, { _id: false });

const QuerySchema = new Schema(
    {
        id: String,
        name: String,
        queryText: String,
        project: String,
        countLimit: Number,
        epicViewType: String,
        customFilters: [CustomFilterSchema],
        levelFilters: [LevelFilterSchema],
        order: Number,
    },
    { collection: "queries" },
);

const ExportSettingsSchema = new Schema(
    {
        oneCellExportEnabled: Boolean,
	    oneCellExportTemplate: String,
	    individualCellsTemplates: [String]
    },
    { collection: "export-settings" },
);

const MemberSchema = new Schema({
    login: String,
    name: String,
});

const SettingsSchema = new Schema(
    {
        jiraLogin: String,
        jiraPassword: String,
        jiraServer: String,
        project: String,
        boardId: Number,
        timeout: Number,
        demoModeEnabled: Boolean,
        teamMembers: [MemberSchema],
        theme: { type: String, enum: ["light", "dark"], default: "light" },
    },
    { collection: "settings" },
);

const LinkTypeSchema = new Schema({
    id: String,
    type: String,
    direction: String,
    name: String
}, { _id: false });

const LinkTypesSchema = new Schema([LinkTypeSchema], { collection: "link-types" });

const IssueStatusSchema= new Schema({
    id: String,
    name: String,
    category: String
});

const IssueTypeSchema = new Schema({
    id: String,
    name: String,
    icon: String,
    statuses: [IssueStatusSchema],
});

const IssueTypesSchema = new Schema([IssueTypeSchema], { collection: "issue-types" });

const JiraMockSchema = new Schema(
    {
        method: Schema.Types.Mixed,
        path: Schema.Types.Mixed,
        query: Schema.Types.Mixed,
        body: Schema.Types.Mixed,
        response: Schema.Types.Mixed,
    },
    { collection: "jira-mocks", strict: false },
);


const Query = model("Query", QuerySchema);
const Settings = model("Settings", SettingsSchema);
const ExportSettings = model("ExportSettings", ExportSettingsSchema);
const LinkTypes = model("LinkTypes", LinkTypesSchema);
const IssueTypes = model("IssueTypes", IssueTypesSchema);
const JiraMock = model("JiraMock", JiraMockSchema);

function matchesMockPath(mockPath, requestPath) {
    if (mockPath === null || mockPath === undefined) {
        return true;
    }

    if (typeof mockPath !== "string") {
        return false;
    }

    const mockSegments = mockPath.split("/");
    const requestSegments = requestPath.split("/");

    return (
        mockSegments.length === requestSegments.length &&
        mockSegments.every(
            (segment, index) =>
                segment.startsWith(":") || segment === requestSegments[index],
        )
    );
}

function normalizeMockQuery(query) {
    if (typeof query === "string") {
        return [...new URLSearchParams(query.replace(/^\?/, "")).entries()]
            .sort(([keyA, valueA], [keyB, valueB]) =>
                keyA.localeCompare(keyB) || valueA.localeCompare(valueB),
            );
    }

    if (query && typeof query === "object" && !Array.isArray(query)) {
        return Object.entries(query)
            .flatMap(([key, value]) =>
                (Array.isArray(value) ? value : [value]).map((item) => [
                    key,
                    String(item),
                ]),
            )
            .sort(([keyA, valueA], [keyB, valueB]) =>
                keyA.localeCompare(keyB) || valueA.localeCompare(valueB),
            );
    }

    return null;
}

function matchesMockQuery(mockQuery, requestUrl, ignoredRequestKeys = []) {
    if (mockQuery === null || mockQuery === undefined) {
        return true;
    }

    const requestQuery = normalizeMockQuery(
        new URL(requestUrl, "http://localhost").searchParams.toString(),
    ).filter(([key]) => !ignoredRequestKeys.includes(key));
    const expectedQuery = normalizeMockQuery(mockQuery);

    return (
        expectedQuery !== null &&
        JSON.stringify(expectedQuery) === JSON.stringify(requestQuery)
    );
}

function normalizeMockBody(value) {
    if (value === null || value === undefined) {
        return value;
    }

    if (typeof value === "string") {
        try {
            return normalizeMockBody(JSON.parse(value));
        } catch {
            return value;
        }
    }

    if (Array.isArray(value)) {
        return value.map(normalizeMockBody);
    }

    if (typeof value === "object") {
        return Object.keys(value)
            .sort()
            .reduce((normalized, key) => {
                normalized[key] = normalizeMockBody(value[key]);
                return normalized;
            }, {});
    }

    return value;
}

function matchesMockBody(
    mockBody,
    requestBody,
    method,
    ignoredRequestKeys = [],
) {
    if (method !== "POST") {
        return true;
    }

    if (mockBody === null || mockBody === undefined) {
        return true;
    }

    const comparableRequestBody = { ...requestBody };
    for (const key of ignoredRequestKeys) {
        if (!Object.hasOwn(mockBody, key)) {
            delete comparableRequestBody[key];
        }
    }

    return JSON.stringify(normalizeMockBody(mockBody)) ===
        JSON.stringify(normalizeMockBody(comparableRequestBody));
}

async function findJiraMock(req, demoModeEnabled) {
    if (!demoModeEnabled) {
        return null;
    }

    const mocks = await JiraMock.find({
        $or: [{ method: req.method }, { method: null }],
    });
    const matchingMocks = mocks.filter((mock) => {
        const comparisons = {
            method:
                mock.method === null ||
                mock.method === undefined ||
                mock.method === req.method,
            path: matchesMockPath(mock.path, req.path),
            query: matchesMockQuery(
                mock.query,
                req.originalUrl,
                req.path === "/search" ? ["limit"] : [],
            ),
            body: matchesMockBody(
                mock.body,
                req.body,
                req.method,
                req.path === "/search/start" ? ["countLimit"] : [],
            ),
        };
        const matched = Object.values(comparisons).every(Boolean);

        console.log(
            "[jira-mock] comparison",
            JSON.stringify(
                {
                    mockId: mock._id,
                    mock: {
                        method: mock.method,
                        path: mock.path,
                        query: mock.query,
                        body: mock.body,
                    },
                    request: {
                        method: req.method,
                        path: req.path,
                        query: req.query,
                        body: req.body,
                    },
                    comparisons,
                    result: matched ? "matched" : "not matched",
                },
                (_key, value) =>
                    value === undefined ? "<undefined>" : value,
            ),
        );

        return matched;
    });

    matchingMocks.sort((first, second) => {
        const specificity = (mock) =>
            ["method", "path", "query", "body"].filter(
                (field) => mock[field] !== null && mock[field] !== undefined,
            ).length;

        return specificity(second) - specificity(first);
    });

    return matchingMocks[0] ?? null;
}

async function respondWithJiraMock(req, res, demoModeEnabled, transformResponse) {
    const mock = await findJiraMock(req, demoModeEnabled);
    if (!mock) {
        return false;
    }

    const response = transformResponse
        ? transformResponse(mock.response)
        : mock.response;
    res.status(200).json(response);
    return true;
}

async function getQueryList(res) {
    try {
        const queries = await Query.find(
            {},
            { id: 1, name: 1, _id: 0 },
        ).sort({ order: 1 });
        const queryList = queries.map((query) => ({
            id: query.id,
            name: query.name,
        }));

        return res.status(200).json(queryList);
    } catch (error) {
        console.error(error);
        return res
            .status(500)
            .json({ error: `Ошибка сервера при поиске запросов: ${error}` });
    }
}

async function getQueryById(req, res) {
    try {
        const { id } = req.params;
        const query = await Query.findOne({ id }, { _id: 0 });

        if (!query) {
            return res.status(404).json({ message: "Запрос не найден" });
        }

        return res.status(200).json(query);
    } catch (error) {
        console.error(error);
        return res
            .status(500)
            .json({ error: `Ошибка сервера при поиске запроса: ${error}`});
    }
}

async function insertQuery(req, res) {
    try {
        if (
            !req.body ||
            typeof req.body !== "object" ||
            Array.isArray(req.body)
        ) {
            return res
                .status(400)
                .json({ error: "Тело запроса должно быть объектом" });
        }

        if (Object.prototype.hasOwnProperty.call(req.body, "id")) {
            return res
                .status(400)
                .json({ error: "Поле id не должно передаваться" });
        }

        const last_query = await Query.findOne({}, { _id: 0 }).sort({ order: -1 });
        let next_order = 1;
        if (last_query) {
            next_order = last_query.order + 1;
        }

        const query = await Query.create({
            ...req.body,
            id: randomUUID(),
            order: next_order
        });

        const queryDocument = query.toObject({ versionKey: false });
        delete queryDocument._id;

        return res.status(201).json(queryDocument);
    } catch (error) {
        console.error(error);
        return res
            .status(500)
            .json({ error: `Ошибка сервера при сохранении запроса: ${error}` });
    }
}

async function swapQueries(req, res) {
    try {
        if (
            !req.body ||
            typeof req.body !== "object" ||
            Array.isArray(req.body)
        ) {
            return res
                .status(400)
                .json({ error: "Тело запроса должно быть объектом" });
        }

        if (!Object.prototype.hasOwnProperty.call(req.body, "firstId") ||
            !Object.prototype.hasOwnProperty.call(req.body, "secondId")
        ) {
            return res
                .status(400)
                .json({ error: "Должны передаваться поля firstId и secondId" });
        }

        const query1 = await Query.findOne({id: req.body.firstId}, { _id: 0 });
        const query2 = await Query.findOne({id: req.body.secondId}, { _id: 0 });

        await Query.bulkWrite([
            {
                updateOne: {
                    filter: { id: req.body.firstId },
                    update: { $set: { order: query2.order } }
                }
            },
            {
                updateOne: {
                    filter: { id: req.body.secondId },
                    update: { $set: { order: query1.order } }
                }
            }
        ]);

        return res.status(200).json({ message: "Изменение порядка запросов выполнено." });

    } catch (error) {
        console.error(error);
        return res
            .status(500)
            .json({ error: `Ошибка сервера при изменении порядка объектов: ${error}` });
    }
}

async function updateQueryById(req, res) {
    try {
        const { id } = req.params;

        if (
            !req.body ||
            typeof req.body !== "object" ||
            Array.isArray(req.body)
        ) {
            return res
                .status(400)
                .json({ error: "Тело запроса должно быть объектом" });
        }

        const updatedQuery = {
            ...req.body,
            id,
        };
        
        console.log(`updatedQuery: ${JSON.stringify(updatedQuery)}`);

        const query = await Query.findOneAndUpdate(
            { id },
            { $set: updatedQuery },
            { returnDocument: "after", runValidators: true },
        );
        
        console.log(`query: ${JSON.stringify(query)}`);
        
        if (!query) {
            return res
                .status(404)
                .json({ error: "Документ с указанным id не найден" });
        }

        const queryDocument = query.toObject({ versionKey: false });
        delete queryDocument._id;

        return res.status(200).json(queryDocument);
    } catch (error) {
        console.error(error);
        return res
            .status(500)
            .json({ error: `Ошибка сервера при обновлении запроса: ${error}` });
    }
}

async function deleteQueryById(req, res) {
    try {
        const { id } = req.params;

        const query = await Query.findOne({ id }, { _id: 0 });

        if (!query) {
            return res.status(404).json({ message: "Запрос не найден" });
        }

        await Query.deleteOne({ id });

        const queryDocument = query.toObject({ versionKey: false });
        delete queryDocument._id;

        return res.status(200).json(queryDocument);
    } catch (error) {
        console.error(error);
        return res
            .status(500)
            .json({ error: `Ошибка сервера при обновлении запроса: ${error}` });
    }
}

async function getSettings(res) {
    try {
        const settings = await Settings.findOne(
            {},
            { _id: 0, "teamMembers._id": 0 },
        );
        return res.status(200).json(settings);
    } catch (error) {
        console.error(error);
        return res
            .status(500)
            .json({ error: `Ошибка сервера при поиске настроек: ${error}` });
    }
}

async function updateSettings(req, res) {
    try {
        if (
            !req.body ||
            typeof req.body !== "object" ||
            Array.isArray(req.body)
        ) {
            return res
                .status(400)
                .json({ error: "Тело запроса должно быть объектом" });
        }

        const updated_settings = { ...req.body };
        const settings = await Settings.findOneAndUpdate(
            {},
            { $set: updated_settings },
            { returnDocument: "after", runValidators: true },
        );

        if (!settings) {
            return res
                .status(404)
                .json({ error: "Документ настроек не найден в базе данных!" });
        }

        const settingsDocument = settings.toObject({ versionKey: false });
        delete settingsDocument._id;

        JiraClient.resetConnection();

        return res.status(200).json(settingsDocument);
    } catch (error) {
        console.error(error);
        return res
            .status(500)
            .json({ error: `Ошибка сервера при обновлении настроек: ${error}` });
    }
}

async function getExportSettings(res) {
    try {
        const exportSettings = await ExportSettings.findOne(
            {},
            { _id: 0 },
        );
        return res.status(200).json(exportSettings);
    } catch (error) {
        console.error(error);
        return res
            .status(500)
            .json({ error: `Ошибка сервера при поиске настроек экспорта: ${error}` });
    }
}

async function updateExportSettings(req, res) {
    try {
        if (
            !req.body ||
            typeof req.body !== "object" ||
            Array.isArray(req.body)
        ) {
            return res
                .status(400)
                .json({ error: "Тело запроса должно быть объектом" });
        }

        const updated_settings = { ...req.body };
        const settings = await ExportSettings.findOneAndUpdate(
            {},
            { $set: updated_settings },
            { upsert: true, returnDocument: "after", runValidators: true },
        );

        const settingsDocument = settings.toObject({ versionKey: false });
        delete settingsDocument._id;

        return res.status(200).json(settingsDocument);
    } catch (error) {
        console.error(error);
        return res
            .status(500)
            .json({ error: `Ошибка сервера при обновлении настроек: ${error}` });
    }
}

async function getLinkTypes(res) {
    try {
        const linkTypes = await LinkTypes.find(
            {},
            { _id: 0},
        );
        return res.status(200).json(linkTypes);
    } catch (error) {
        console.error(error);
        return res
            .status(500)
            .json({ error: `Ошибка сервера при поиске типов связей: ${error}` });
    }
}

async function getIssueTypes(res) {
    try {
        const issueTypes = await IssueTypes.find(
            {},
            { _id: 0},
        );
        return res.status(200).json(issueTypes);
    } catch (error) {
        console.error(error);
        return res
            .status(500)
            .json({ error: `Ошибка сервера при поиске типов рабочих элементов: ${error}` });
    }
}

function filterAndSortSprints(sprints) {
    if (!Array.isArray(sprints)) {
        return [];
    }

    const now = new Date();
    const cutoff = new Date(now);
    const dayOfMonth = cutoff.getDate();
    cutoff.setDate(1);
    cutoff.setMonth(cutoff.getMonth() - 3);
    const lastDayOfCutoffMonth = new Date(
        cutoff.getFullYear(),
        cutoff.getMonth() + 1,
        0,
    ).getDate();
    cutoff.setDate(Math.min(dayOfMonth, lastDayOfCutoffMonth));
    const cutoffTime = cutoff.getTime();

    return sprints
        .filter((sprint) => {
            if (!sprint?.startDate && sprint.state == "future") {
                return true;
            }

            const startDate = new Date(sprint.startDate);
            const startTime = startDate.getTime();
            return !Number.isNaN(startTime) && startTime >= cutoffTime;
        })
        .sort((first, second) => {
            const firstTime = first?.startDate
                ? new Date(first.startDate).getTime()
                : Number.NaN;
            const secondTime = second?.startDate
                ? new Date(second.startDate).getTime()
                : Number.NaN;
            const firstHasDate = Number.isFinite(firstTime);
            const secondHasDate = Number.isFinite(secondTime);

            if (!firstHasDate || !secondHasDate) {
                return firstHasDate === secondHasDate
                    ? 0
                    : firstHasDate
                      ? -1
                      : 1;
            }

            const firstDistance = Math.abs(firstTime - now.getTime());
            const secondDistance = Math.abs(secondTime - now.getTime());
            return firstDistance - secondDistance;
        });
}

async function getSprints(req, res) {
    try {
        const settings = await Settings.findOne(
            {},
            { _id: 0, "teamMembers._id": 0 },
        );

        if (
            settings?.demoModeEnabled &&
            (await respondWithJiraMock(
                req,
                res,
                settings.demoModeEnabled,
                (response) => filterAndSortSprints(
                    Array.isArray(response)
                        ? response
                        : response?.values ?? [],
                ),
            ))
        ) {
            return;
        }

        const config = {
            baseUrl: settings.jiraServer,
            username: settings.jiraLogin,
            password: settings.jiraPassword
        };

        // Устанавливает соединение и проверяет credentials через /myself
        const jira1 = await JiraClient.getConnection(config);
    
        // Запрашиваем спринты, используя метод созданного подключения
        const boardId = settings.boardId;
        const pageSize = 50;
        let startAt = 0;
        let hasMore = true;
        const sprints = [];

        while (hasMore) {
            const response = await jira1.request(
                `/rest/agile/1.0/board/${boardId}/sprint?startAt=${startAt}&maxResults=${pageSize}`,
            );
            const chunk = Array.isArray(response?.values) ? response.values : [];

            if (chunk.length === 0) {
                hasMore = false;
                continue;
            }

            sprints.push(...chunk);
            startAt += chunk.length;

            if (response?.isLast === true) {
                hasMore = false;
            } else if (Number.isFinite(response?.total)) {
                hasMore = startAt < response.total;
            } else {
                hasMore = chunk.length === pageSize;
            }
        }

        return res.status(200).json(filterAndSortSprints(sprints));
    } catch (error) {
        console.error(error);
        return res
            .status(500)
            .json({ error: `Ошибка сервера при получении информации о спринтах: ${error}` });
    }
}

async function getIssuesByJql(req, res) {
    const controller = new AbortController();
    res.on("close", () => {
        if (!res.writableEnded) {
            controller.abort();
        }
    });

    try {
        const { jql } = req.query;
        const requestedLimit =
            req.query.limit === undefined ? 1000 : Number(req.query.limit);
        if (!jql) {
            return res.status(400).json({ error: "Параметр 'jql' обязателен в query-строке запроса." });
        }
        if (
            !Number.isInteger(requestedLimit) ||
            requestedLimit < 1 ||
            requestedLimit > 1000
        ) {
            return res
                .status(400)
                .json({ error: "Лимит элементов должен быть от 1 до 1000." });
        }

        const settings = await Settings.findOne({}, { demoModeEnabled: 1 });
        if (
            settings?.demoModeEnabled &&
            (await respondWithJiraMock(
                req,
                res,
                settings.demoModeEnabled,
                (response) =>
                    Array.isArray(response)
                        ? response.slice(0, requestedLimit)
                        : response,
            ))
        ) {
            return;
        }

        const jira = await JiraClient.getConnection(undefined, {
            signal: controller.signal,
        });

        const endpoint = `/rest/api/2/search?jql=${encodeURIComponent(jql)}&maxResults=${requestedLimit}&fields=summary,description,issuetype,status,creator,assignee,reporter,issuelinks,customfield_10372,customfield_10375`;

        console.log(`Запрос задач по JQL: ${jql}`);
        const searchResult = await jira.request(endpoint, {
            signal: controller.signal,
        });
        
        console.log("Задачи получены. Всего найдено:", searchResult.total);

        return res
            .status(200)
            .json(searchResult.issues.slice(0, requestedLimit));

    } catch (error) {
        if (controller.signal.aborted) {
            return;
        }
        console.error(error);
        return res
            .status(500)
            .json({ error: `Ошибка сервера при получении задач по JQL: ${error.message}` });
    }
}

async function startSearch(req, res) {
    const requestStartedAt = Date.now();
    try {
        const { jql } = req.body;
        const countLimit =
            req.body.countLimit === undefined ? 0 : Number(req.body.countLimit);
        const settings = await Settings.findOne(
            {},
            { _id: 0, "teamMembers._id": 0 },
        );
        if (
            settings?.demoModeEnabled &&
            (await respondWithJiraMock(req, res, settings.demoModeEnabled))
        ) {
            return;
        }

        if (!jql) {
            return res.status(400).json({ error: "Параметр 'jql' обязателен." });
        }
        if (
            !Number.isInteger(countLimit) ||
            countLimit < 0
        ) {
            return res
                .status(400)
                .json({ error: "Лимит элементов должен быть неотрицательным целым числом." });
        }
        if (!settings) {
            return res.status(500).json({ error: "Настройки не найдены." });
        }

        const timeoutSeconds = Number(settings.timeout);
        if (!Number.isFinite(timeoutSeconds) || timeoutSeconds <= 0) {
            return res
                .status(400)
                .json({ error: "Таймаут должен быть положительным числом." });
        }
        if (req.aborted || res.destroyed) {
            return;
        }

        const taskId = uuidv4(); // Генерируем уникальный ID для этой сессии
        const controller = new AbortController();

        // Инициализируем состояние задачи в памяти
        const task = {
            status: "processing",
            issues: [],
            total: 0,
            countLimit,
            limitReached: false,
            isCancelled: false,
            error: null,
            controller,
            timeoutTimer: null,
        };
        activeTasks.set(taskId, task);
        task.timeoutTimer = setTimeout(() => {
            if (task.status !== "processing") {
                return;
            }
            task.timeoutTimer = null;
            task.status = "timedout";
            task.issues = [];
            task.controller.abort();
            console.log(`[Task ${taskId}] Превышен таймаут выполнения.`);
        }, Math.max(
            0,
            timeoutSeconds * 1000 - (Date.now() - requestStartedAt),
        ));

        // Запускаем тяжелый процесс В ФОНЕ (без await!)
        runJiraBackgroundSearch(taskId, jql, settings);

        // МГНОВЕННО возвращаем клиенту ID задачи
        return res.status(202).json({ taskId });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
}

async function getSearchStatus(req, res) {
    try {
        const settings = await Settings.findOne({}, { demoModeEnabled: 1 });
        if (
            settings?.demoModeEnabled &&
            (await respondWithJiraMock(req, res, settings.demoModeEnabled))
        ) {
            return;
        }

        const { taskId } = req.params;
        const task = activeTasks.get(taskId);

        if (!task) {
            return res.status(404).json({ error: "Задача не найдена или устарела" });
        }

        return res.status(200).json({
            status: task.status,
            progress: task.issues.length,
            total: task.total,
            limitReached: task.limitReached,
            error: task.error,
            issues: task.issues
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({
            error: `Ошибка сервера при получении статуса поиска: ${error.message}`,
        });
    }
}

async function cancelSearch(req, res) {
    const { taskId } = req.params;
    const task = activeTasks.get(taskId);

    if (!task) {
        return res.status(404).json({ error: "Задача не найдена" });
    }

    if (task.status === "processing") {
        task.isCancelled = true; // Выставляем флаг отмены. Фоновый цикл увидит его на следующей итерации.
        task.status = "cancelled";
        clearTimeout(task.timeoutTimer);
        task.controller.abort();
        console.log(`[Task ${taskId}] Пользователь запросил отмену.`);
        return res.status(200).json({ message: "Запрос на отмену принят." });
    }
    if (
        task.status === "cancelled" ||
        task.status === "timedout" ||
        task.status === "completed"
    ) {
        return res.status(200).json({ message: "Задача уже остановлена." });
    }

    return res.status(400).json({ message: `Нельзя отменить задачу в статусе ${task.status}` });
}

async function processComments(comments) {
    return comments.map(c => ({
        author: c.author.displayName,
        created: c.created,
        comment: c.body
    }))
}

async function getIssueComments(req, res) {
    try {
        const { issueId } = req.params;
        const settings = await Settings.findOne(
            {},
            { _id: 0, "teamMembers._id": 0 },
        );

        const config = {
            baseUrl: settings.jiraServer,
            username: settings.jiraLogin,
            password: settings.jiraPassword
        };

        // Устанавливает соединение и проверяет credentials через /myself
        const jira1 = await JiraClient.getConnection(config);
    
        const response = await jira1.request(
            `/rest/api/2/issue/${issueId}/comment`,
        );

        return res.status(200).json(await processComments(response?.comments));
    } catch (error) {
        console.error(error);
        return res
            .status(500)
            .json({ error: `Ошибка сервера при получении информации о комментариях: ${error}` });
    }
}

async function addIssueComment(req, res) {
    console.log("Entered addIssueComment");
    try {
        const { issueKey } = req.params;
        const { body } = req.body ?? {};

        if (typeof body !== "string" || !body.trim()) {
            return res.status(400).json({ error: "Текст комментария не может быть пустым." });
        }

        const settings = await Settings.findOne(
            {},
            { _id: 0, "teamMembers._id": 0 },
        );
        if (!settings) {
            return res.status(500).json({ error: "Настройки Jira не найдены." });
        }

        const config = {
            baseUrl: settings.jiraServer,
            username: settings.jiraLogin,
            password: settings.jiraPassword,
        };
        const jira = await JiraClient.getConnection(config);
        console.log(`Добавление комментария к задаче ${issueKey}: ${JSON.stringify({ body })}`);
        const response = await jira.request(
            `/rest/api/2/issue/${encodeURIComponent(issueKey)}/comment`,
            {
                method: "POST",
                body: JSON.stringify({ body }),
            },
        );

        return res.status(201).json(response);
    } catch (error) {
        console.error("Не удалось добавить комментарий в Jira:", error);
        return res.status(500).json({
            error: `Ошибка сервера при добавлении комментария: ${error.message}`,
        });
    }
}

async function runJiraBackgroundSearch(taskId, jql, settings) {
    const task = activeTasks.get(taskId);
    
    try {
        const config = { baseUrl: settings.jiraServer, username: settings.jiraLogin, password: settings.jiraPassword };
        const jira = await JiraClient.getConnection(config, {
            signal: task.controller.signal,
        });

        const pageSize = 100;
        let startAt = 0;
        let totalIssuesInJira = 0;

        do {
            // ПРОВЕРКА НА ИТЕРАЦИИ: Не отменил ли пользователь задачу, пока мы ждали прошлую порцию?
            if (task.status !== "processing" || task.isCancelled) {
                console.log(`[Task ${taskId}] Цикл остановлен по требованию пользователя.`);
                return; // Просто выходим, статус уже изменен на "cancelled" в эндпоинте отмены
            }

            const requestedPageSize =
                task.countLimit > 0
                    ? Math.min(pageSize, task.countLimit - startAt)
                    : pageSize;
            const endpoint = `/rest/api/2/search?jql=${encodeURIComponent(jql)}&startAt=${startAt}&maxResults=${requestedPageSize}&fields=summary,description,issuetype,status,creator,assignee,reporter,issuelinks,customfield_10372,customfield_10375`;
            const searchResult = await jira.request(endpoint, {
                signal: task.controller.signal,
            });
            if (task.status !== "processing" || task.isCancelled) {
                return;
            }
            
            const receivedChunk = searchResult.issues || [];
            const chunk =
                task.countLimit > 0
                    ? receivedChunk.slice(0, task.countLimit - startAt)
                    : receivedChunk;
            totalIssuesInJira = searchResult.total;
            task.total = totalIssuesInJira;

            if (chunk.length === 0) break;

            // Наполняем задачу данными прямо в памяти
            task.issues = task.issues.concat(chunk);

            startAt += chunk.length;
            task.limitReached =
                task.countLimit > 0 && task.issues.length >= task.countLimit;
            if (task.limitReached) {
                break;
            }

            await new Promise(resolve => {
                const finishDelay = () => {
                    clearTimeout(delayTimer);
                    task.controller.signal.removeEventListener(
                        "abort",
                        finishDelay,
                    );
                    resolve();
                };
                const delayTimer = setTimeout(finishDelay, 100);
                task.controller.signal.addEventListener(
                    "abort",
                    finishDelay,
                    { once: true },
                );
            });

        } while (startAt < totalIssuesInJira);

        // Если дошли сюда и никто не отменил — задача успешно выполнена
        if (task.status === "processing" && !task.isCancelled) {
            task.status = "completed";
            console.log(`[Task ${taskId}] Успешно завершена. Собрано задач: ${task.issues.length}`);
        }

    } catch (error) {
        if (task.status === "processing") {
            console.error(`[Task ${taskId}] Ошибка выполнения:`, error);
            task.status = "failed";
            task.error = error.message;
        }
    } finally {
        clearTimeout(task.timeoutTimer);
    }
}

app.use("/queries", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

app.get("/queries", async (req, res) => {
    getQueryList(res);
});

app.post("/queries", async (req, res) => {
    insertQuery(req, res);
});

app.patch("/queries", async (req, res) => {
    swapQueries(req, res);
});

app.get("/queries/:id", async (req, res) => {
    getQueryById(req, res);
});

app.put("/queries/:id", async (req, res) => {
    updateQueryById(req, res);
});

app.delete("/queries/:id", async (req, res) => {
    deleteQueryById(req, res);
});

app.get("/settings", async (req, res) => {
    getSettings(res);
});

app.put("/settings", async (req, res) => {
    updateSettings(req, res);
});

app.get("/settings/export", async (req, res) => {
    getExportSettings(res);
});

app.put("/settings/export", async (req, res) => {
    updateExportSettings(req, res);
});

app.get("/issue-types", async (req, res) => {
    getIssueTypes(res);
});

app.get("/link-types", async (req, res) => {
    getLinkTypes(res);
});

app.get("/sprints", async (req, res) => {
    getSprints(req, res);
});

app.get("/search", async (req, res) => {
    getIssuesByJql(req, res);
});

app.post("/search/start", async (req, res) => {
    startSearch(req, res);
});

app.get("/search/status/:taskId", (req, res) => {
    getSearchStatus(req, res)
});

// 3. ПРИНУДИТЕЛЬНАЯ ОТМЕНА ЗАДАЧИ ПОЛЬЗОВАТЕЛЕМ
app.post("/search/cancel/:taskId", (req, res) => {
    cancelSearch(req, res)
});

app.get("/issues/:issueId/comments", (req, res) => {
    getIssueComments(req, res)
});

app.post("/issues/:issueKey/comments", (req, res) => {
    addIssueComment(req, res);
});

app.listen(PORT, () => {
    console.log(`Сервер запущен на http://localhost:${PORT}`);
});
