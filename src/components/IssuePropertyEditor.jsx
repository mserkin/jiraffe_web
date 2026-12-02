import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { VscCopy } from "react-icons/vsc";
import axios from "axios";

import { selectSelectedIssue } from "../redux/slices/selectedIssueSlice";
import styles from "./IssuePropertyEditor.module.css";
import {
    selectIssueTypes,
    selectSprints,
} from "../redux/slices/jiraMetadataSlice";
import { selectJiraServer, selectTeamMembers } from "../redux/slices/settingsSlice";
import { BACKEND_URI, JIRA_ISSUE_URL_PATH } from "../modules/const";


const IssuePropertyEditor = () => {
    const selectedIssue = useSelector(selectSelectedIssue);
    const issueTypes = useSelector(selectIssueTypes);
    const sprints = useSelector(selectSprints);
    const issueSprint = selectedIssue.sprints[selectedIssue.sprints.length - 1];
    const issueSprintId =
        typeof issueSprint === "string"
            ? issueSprint.match(/\bid=(\d+)/)?.[1]
            : issueSprint?.id;
    const selectedSprint =
        issueSprintId == null
            ? undefined
            : sprints.find(
                  (sprint) => String(sprint.id) === String(issueSprintId),
              );
    const teamMembers = useSelector(selectTeamMembers);
    const jiraServer = useSelector(selectJiraServer);
    const [isCopiedSnackbarVisible, setIsCopiedSnackbarVisible] = useState(false);
    const [issueTypeIconFailed, setIssueTypeIconFailed] = useState(false);
    const [isCommentDialogOpen, setIsCommentDialogOpen] = useState(false);
    const [commentText, setCommentText] = useState("");
    const [isSubmittingComment, setIsSubmittingComment] = useState(false);
    const [commentSubmissionError, setCommentSubmissionError] = useState("");
    const [commentsReloadVersion, setCommentsReloadVersion] = useState(0);
    const [commentsState, setCommentsState] = useState({
        issueId: null,
        comments: [],
        error: "",
    });
    const commentDialogRef = useRef(null);
    const snackbarTimerRef = useRef(null);

    useEffect(() => {
        return () => {
            if (snackbarTimerRef.current !== null) {
                clearTimeout(snackbarTimerRef.current);
            }
        };
    }, []);

    useEffect(() => {
        setIssueTypeIconFailed(false);
    }, [selectedIssue.issueTypeIcon]);

    useEffect(() => {
        if (isCommentDialogOpen && !commentDialogRef.current?.open) {
            commentDialogRef.current?.showModal();
        }
    }, [isCommentDialogOpen]);

    useEffect(() => {
        if (selectedIssue.issueId === null) {
            return undefined;
        }

        const controller = new AbortController();

        axios
            .get(
                `${BACKEND_URI}issues/${encodeURIComponent(selectedIssue.issueId)}/comments`,
                { signal: controller.signal },
            )
            .then(({ data }) => {
                if (controller.signal.aborted) {
                    return;
                }
                if (!Array.isArray(data)) {
                    throw new Error("Сервер вернул некорректный список комментариев.");
                }
                setCommentsState({
                    issueId: selectedIssue.issueId,
                    comments: data,
                    error: "",
                });
            })
            .catch((error) => {
                if (controller.signal.aborted) {
                    return;
                }
                console.error("Не удалось загрузить комментарии задачи:", error);
                setCommentsState({
                    issueId: selectedIssue.issueId,
                    comments: [],
                    error:
                        error.response?.data?.error ??
                        error.message ??
                        "Не удалось загрузить комментарии задачи.",
                });
            });

        return () => controller.abort();
    }, [selectedIssue.issueId, commentsReloadVersion]);

    const handleSummaryChange = (event) => {}
    const handleStatusChange = (event) => {}
    const handleSprintChange = (event) => {}
    const handleCreatorChange = (event) => {}
    const handleAssigneeChange = (event) => {}
    const handleReporterChange = (event) => {}
    const handleStoryPointsChange = (event) => {}

    const handleCopyIssueLink = async () => {
        if (!selectedIssue.key || !navigator.clipboard) {
            return;
        }

        const issueUrl = `${jiraServer}${JIRA_ISSUE_URL_PATH}${selectedIssue.key}`;

        try {
            await navigator.clipboard.writeText(issueUrl);
            setIsCopiedSnackbarVisible(true);

            if (snackbarTimerRef.current !== null) {
                clearTimeout(snackbarTimerRef.current);
            }
            snackbarTimerRef.current = setTimeout(() => {
                setIsCopiedSnackbarVisible(false);
                snackbarTimerRef.current = null;
            }, 3000);
        } catch (error) {
            console.error("Не удалось скопировать ссылку на задачу:", error);
        }
    };

    const handleSubmitComment = async () => {
        if (!selectedIssue.key || !commentText.trim() || isSubmittingComment) {
            return;
        }

        const issueKey = selectedIssue.key;
        setIsSubmittingComment(true);
        setCommentSubmissionError("");

        try {
            await axios.post(
                `${BACKEND_URI}issues/${encodeURIComponent(issueKey)}/comments`,
                { body: commentText },
            );
            setIsCommentDialogOpen(false);
            setCommentText("");
            if (selectedIssue.key === issueKey) {
                setCommentsReloadVersion((version) => version + 1);
            }
        } catch (error) {
            console.error("Не удалось добавить комментарий к задаче:", error);
            setCommentSubmissionError(
                error.response?.data?.error ??
                    error.message ??
                    "Не удалось добавить комментарий.",
            );
        } finally {
            setIsSubmittingComment(false);
        }
    };

    function getStatuses(issuetype, issueTypes) {
        const issueType = issueTypes.find((type) => type.name === issuetype);
        return issueType ? issueType.statuses.map((status) => status.name) : [];
    }

    const currentCommentsState =
        commentsState.issueId === selectedIssue.issueId ? commentsState : null;

    return (
        <div className={styles.gridContainer}>
            <div className={`${styles.field} ${styles.keyDiv}`}>
                <label
                    className={`${styles.item} ${styles.hiddenLabel}`}
                    htmlFor="issue_key"
                    aria-hidden="true"
                >
                    Ключ
                </label>
                <div className={styles.keyInputWrapper}>
                    <input
                        id="issue_key"
                        type="text"
                        disabled={true}
                        className={styles.keyInput}
                        aria-label="Ключ"
                        value={selectedIssue.key ? selectedIssue.key : ""}
                    />
                    <button
                        type="button"
                        className={
                            selectedIssue.key
                                ? styles.copyKeyButton
                                : styles.copyKeyButtonDisabled
                        }
                        disabled={!selectedIssue.key}
                        onClick={handleCopyIssueLink}
                        aria-label="Скопировать ссылку на задачу"
                    >
                        <VscCopy size={16} />
                    </button>
                </div>
            </div>
            <div className={`${styles.field} ${styles.typeDiv}`}>
                <label
                    className={`${styles.item} ${styles.hiddenLabel}`}
                    htmlFor="issue_type"
                    aria-hidden="true"
                >
                    Тип
                </label>
                <div className={styles.typeInputWrapper}>
                    <input
                        id="issue_type"
                        type="text"
                        disabled={true}
                        className={styles.typeInput}
                        aria-label="Тип"
                        value={selectedIssue.issuetype ? selectedIssue.issuetype : ""}
                    />
                    {selectedIssue.key &&
                        selectedIssue.issueTypeIcon &&
                        !issueTypeIconFailed && (
                            <img
                                className={styles.issueTypeIcon}
                                src={`/${encodeURIComponent(
                                    selectedIssue.issueTypeIcon
                                        .toLowerCase()
                                        .endsWith(".png")
                                        ? selectedIssue.issueTypeIcon
                                        : `${selectedIssue.issueTypeIcon}.png`,
                                )}`}
                                alt=""
                                onError={() => setIssueTypeIconFailed(true)}
                            />
                        )}
                </div>
            </div>
            <div className={`${styles.field} ${styles.summary}`}>
                <textarea
                    id="issue_summary"
                    rows={3}
                    className={styles.summaryInput}
                    disabled={selectedIssue.key === null}
                    value={selectedIssue.summary ? selectedIssue.summary : ""}
                    onChange={handleSummaryChange}
                />
            </div>
            <label className={styles.item} htmlFor="issue_status">Статус:</label>
            <div className={styles.item}>
                <select
                    id="issue_status"
                    disabled={selectedIssue.key === null}
                    name="select"
                    value={
                        selectedIssue.status ? selectedIssue.status : "unknown"
                    }
                    onChange={handleStatusChange}
                >
                    {selectedIssue.key === null ? 
                        <option value="unknown">Неизвестный</option>
                        : 
                        getStatuses(selectedIssue.issuetype, issueTypes).map((status) => (
                            <option key={status} value={status}>
                                {status}
                            </option>
                        ))
                    }
                </select>                    
            </div>
            <label className={styles.item} htmlFor="issue_sprint">Спринт:</label>
            <div className={styles.item}>
                <select
                    id="issue_sprint"
                    disabled={selectedIssue.key === null}
                    name="select"
                    value={selectedSprint?.name ?? ""}
                    onChange={handleSprintChange}
                >
                    {selectedIssue.key === null ? 
                        <option value=""></option>
                        : 
                        <>
                            <option value=""></option>
                            {sprints.map((sprint) => (
                                <option key={sprint.id} value={sprint.name}>
                                    {sprint.name}
                                </option>
                            ))}
                        </>
                    }
                </select>
            </div>
            <label className={styles.item} htmlFor="issue_story_points">Стори поинты:</label>
            <div className={styles.item}>
                <select
                    id="issue_story_points"
                    disabled={selectedIssue.key === null}
                    name="select"
                    value={
                        selectedIssue.storyPoints ? selectedIssue.storyPoints : "unknown"
                    }
                    onChange={handleStoryPointsChange}
                >
                    <option value="1">
                        1
                    </option>
                    <option value="2">
                        2
                    </option>
                    <option value="3">
                        3
                    </option>
                    <option value="5">
                        5
                    </option>
                    <option value="8">
                        8
                    </option>
                    <option value="13">
                        13
                    </option>
                </select>
            </div>            
            <label className={styles.item} htmlFor="issue_assignee">Исполнитель:</label>
            <div className={styles.item}>
                <select
                    id="issue_assignee"
                    disabled={selectedIssue.key === null}
                    name="select"
                    value={
                        selectedIssue.assigneeLogin ? selectedIssue.assigneeLogin : "unknown"
                    }
                    onChange={handleAssigneeChange}
                >
                    {selectedIssue.key === null ? 
                        <option value="unknown"></option>
                        : 
                        teamMembers.map((member) => (
                            <option key={member.login} value={member.login}>
                                {member.name}
                            </option>
                        ))
                    }
                </select>
            </div>
            <label className={styles.item} htmlFor="issue_creator">Создатель:</label>
            <div className={styles.item}>
                <select
                    id="issue_creator"
                    disabled={selectedIssue.key === null}
                    name="select"
                    value={
                        selectedIssue.creatorLogin ? selectedIssue.creatorLogin : "unknown"
                    }
                    onChange={handleCreatorChange}
                >
                    {selectedIssue.key === null ? 
                        <option value="unknown"></option>
                        : 
                        teamMembers.map((member) => (
                            <option key={member.login} value={member.login}>
                                {member.name}
                            </option>
                        ))
                    }
                </select>                
            </div>       
            <label className={styles.item} htmlFor="issue_reporter">Ответственный:</label>
            <div className={styles.item}>
                <select
                    id="issue_reporter"
                    disabled={selectedIssue.key === null}
                    name="select"
                    value={
                        selectedIssue.reporterLogin ? selectedIssue.reporterLogin : "unknown"
                    }
                    onChange={handleReporterChange}
                >
                    {selectedIssue.key === null ? 
                        <option value="unknown"></option>
                        : 
                        teamMembers.map((member) => (
                            <option key={member.login} value={member.login}>
                                {member.name}
                            </option>
                        ))
                    }
                </select>                
            </div>                   
            <div className={`${styles.field} ${styles.description}`}>
                <textarea
                    id="issue_description"
                    rows={8}
                    wrap="soft"
                    className={styles.descriptionInput}
                    disabled={selectedIssue.key === null}
                    value={selectedIssue.description ?? ""}
                    aria-label="Описание"
                />
            </div>
            {selectedIssue.issueId !== null && (
                <section className={styles.comments} aria-labelledby="issue_comments_heading">
                    <h3 id="issue_comments_heading">Комментарии</h3>
                    {currentCommentsState === null ? (
                        <p role="status">Загрузка комментариев...</p>
                    ) : currentCommentsState.error ? (
                        <p role="alert">{currentCommentsState.error}</p>
                    ) : currentCommentsState.comments.length === 0 ? (
                        <p>Комментариев нет.</p>
                    ) : (
                        <ul className={styles.commentsList}>
                            {currentCommentsState.comments.map((comment, index) => (
                                <li
                                    className={styles.comment}
                                    key={`${comment.created}-${index}`}
                                >
                                    <div className={styles.commentMeta}>
                                        <strong>{comment.author}</strong>
                                        <time dateTime={comment.created}>
                                            {new Date(comment.created).toLocaleString("ru-RU")}
                                        </time>
                                    </div>
                                    <p>{comment.comment}</p>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            )}
            <div className={styles.addComment}>
                <button
                    type="button"
                    disabled={!selectedIssue.key}
                    onClick={() => {
                        setCommentSubmissionError("");
                        setIsCommentDialogOpen(true);
                    }}
                >
                    Добавить комментарий
                </button>
            </div>
            {isCommentDialogOpen && (
                <dialog
                    ref={commentDialogRef}
                    className={styles.commentDialog}
                    aria-labelledby="add_comment_heading"
                    onCancel={(event) => {
                        event.preventDefault();
                        if (!isSubmittingComment) {
                            setIsCommentDialogOpen(false);
                        }
                    }}
                >
                    <h3 id="add_comment_heading">Добавить комментарий</h3>
                    <textarea
                        autoFocus
                        rows={6}
                        value={commentText}
                        onChange={(event) => setCommentText(event.target.value)}
                        aria-label="Текст комментария"
                        disabled={isSubmittingComment}
                    />
                    {commentSubmissionError && (
                        <p className={styles.commentError} role="alert">
                            {commentSubmissionError}
                        </p>
                    )}
                    <div className={styles.commentDialogButtons}>
                        <button
                            type="button"
                            disabled={
                                isSubmittingComment || !commentText.trim()
                            }
                            onClick={handleSubmitComment}
                        >
                            {isSubmittingComment ? "Отправка..." : "Добавить"}
                        </button>
                        <button
                            type="button"
                            disabled={isSubmittingComment}
                            onClick={() => setIsCommentDialogOpen(false)}
                        >
                            Отмена
                        </button>
                    </div>
                </dialog>
            )}
            {isCopiedSnackbarVisible && (
                <div className={styles.snackbar} role="status" aria-live="polite">
                    Скопировано
                </div>
            )}
        </div>
    );
};

export default IssuePropertyEditor;
