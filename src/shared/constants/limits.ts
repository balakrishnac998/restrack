export const SECRET_CACHE_TTL_MS = 8 * 60 * 60 * 1000;
export const NATIVE_HOST_TIMEOUT_MS = 60_000;

export const LLM_MAX_OUTPUT_TOKENS = 16_000;
export const LLM_REQUEST_TIMEOUT_MS = 120_000;
export const LLM_MAX_RETRIES = 2;

export const CONTEXT_MAX_NARRATIVES = 3;
export const CONTEXT_MAX_SKILLS = 25;
export const SKILLS_FIELD_MAX_ITEMS = 15;
export const SKILL_TAGS_MAX_ITEMS = 10;
export const SKILL_SUBJECT_MAX_WORDS = 4;
export const CONTEXT_MAX_PAST_ANSWERS = 3;
export const CONTEXT_MAX_JD_CHARS = 6_000;
export const CONTEXT_MAX_WRITING_SAMPLES = 3;
export const WRITING_SAMPLE_MIN_CHARS = 200;
export const WRITING_SAMPLE_MAX_CHARS = 900;
export const WRITING_SAMPLE_SCAN_LIMIT = 60;
export const PAGE_TEXT_MAX_CHARS = 12_000;
export const RESUME_TEXT_MAX_CHARS = 30_000;

export const QUESTION_MATCH_THRESHOLD = 0.72;
export const QUESTION_GROUP_THRESHOLD = 0.6;

export const ANSWER_LENGTH_WORDS = { short: 60, medium: 150, long: 300 } as const;

export const DUPLICATE_LOOKBACK_DAYS = 180;
export const FOLLOW_UP_AFTER_DAYS = 14;
export const FOLLOW_UP_CHECK_PERIOD_MINUTES = 60 * 12;

export const AGENT_MAX_TOOL_CALLS_PER_TURN = 8;
export const AGENT_SEARCH_RESULT_LIMIT = 8;

export const LOG_BUFFER_SIZE = 500;

export const BACKUP_PBKDF2_ITERATIONS = 600_000;
export const BACKUP_SALT_BYTES = 16;
export const BACKUP_IV_BYTES = 12;
export const BACKUP_MIN_PASSPHRASE_LENGTH = 8;
export const CHAT_TITLE_MAX_CHARS = 60;

export const MATCH_TOP_KEYWORDS = 30;
export const MIN_KEYWORD_LENGTH = 3;

export const COMBOBOX_OPTION_WAIT_MS = 1_500;
export const COMBOBOX_POLL_MS = 100;
export const STEP_RESCAN_DEBOUNCE_MS = 600;
export const FIELD_EDIT_DEBOUNCE_MS = 400;
export const CHOICE_BUTTONS_MAX_OPTIONS = 4;
export const RADIO_OPTION_LABEL_MAX_CHARS = 120;
export const FIELD_REVEAL_FLASH_MS = 1_500;
export const CONTENT_READY_TIMEOUT_MS = 3_000;
export const CONTENT_READY_POLL_MS = 100;
export const APPLY_MAX_STEPS = 15;
export const APPLY_STEP_WAIT_MS = 10_000;
export const APPLY_STEP_POLL_MS = 500;
export const APPLY_STEP_SETTLE_MS = 1_000;
export const COPY_CONFIRMATION_MS = 1_500;

export const APPLICATION_FORM_MIN_FIELDS = 2;
export const JOB_PAGE_MIN_TEXT_CHARS = 600;
export const SAME_JOB_TITLE_THRESHOLD = 0.6;

export const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const MS_PER_MINUTE = 60 * 1000;

export const SIDE_PANEL_KEPT_TABS = 10;
export const REMEMBERED_CHOICES_MAX = 3;
export const PROFILE_MATCH_MIN_PRECISION = 0.5;
