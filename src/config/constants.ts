/* message */
export const MESSAGE_SET_PANEL_OPEN_OR_NOT = 'set_panel_open_or_not';
export const MESSAGE_OPEN_PANEL = 'action_open_panel';
export const MESSAGE_UPDATE_PANEL_INIT_DATA = 'update_panel_init_data';
export const MESSAGE_WAIT_PANEL_SUMMARY = 'wait_panel_summary';
export const MESSAGE_LOAD_THREAD = 'action_load_thread';
export const MESSAGE_RUN_GRAPH_STREAM = 'run_graph_stream';
export const MESSAGE_RETRY_GRAPH_STREAM = 'retry_graph_stream';
export const MESSAGE_CANCEL_NOT_STARTED_MESSAGE = 'cancel_not_started_message';
export const MESSAGE_WARM_UP_TRANSLATION = 'warm_up_translation';
export const MESSAGE_TRANSLATE_LIVE_CAPTION = 'translate_live_caption';
export const MESSAGE_TRANSLATE_SUBTITLES = 'translate_subtitles';
export const MESSAGE_INJECT_TWITCH_BRIDGE = 'inject_twitch_bridge';
export const MESSAGE_SCC_CAPTION_SNAPSHOT = 'scc_caption_snapshot';
export const MESSAGE_SCC_SET_HIDDEN = 'scc_set_hidden';
export const MESSAGE_INJECT_NETFLIX_BRIDGE = 'inject_netflix_bridge';
export const MESSAGE_CONTEXT_MENU_TRANSLATE_PAGE = 'context_menu_translate_page';
export const MESSAGE_TRANSLATE_FRAMES = 'translate_frames';
// The toggle's drag free button → background: lift the page's copy blocks in every frame (lib/dragFree.ts).
export const MESSAGE_SET_DRAG_FREE = 'set_drag_free';
export const MESSAGE_REMEMBER_THREAD = 'action_remember_thread';
// Questions to ask next, offered under a finished summary (ChatModelHandler.suggestQuestions).
export const MESSAGE_SUGGEST_QUESTIONS = 'action_suggest_questions';
export const MESSAGE_TRANSLATE_IMAGE = 'action_translate_image';
// Looked up before a question goes out (services/chatLookup.ts): the open tabs that may answer it,
// and the words to search past chats and browsing history with.
export const MESSAGE_PICK_OPEN_TABS = 'action_pick_open_tabs';
export const MESSAGE_HISTORY_SEARCH_TERMS = 'action_history_search_terms';
// The Shizue app's brain (lib/brain.ts): connecting and disconnecting from the settings, and the
// lines read for a question before it goes out. Answered only to the extension's own pages.
export const MESSAGE_BRAIN_SETTINGS = 'action_brain_settings';
export const MESSAGE_BRAIN_ALLOWED = 'action_brain_allowed';
export const MESSAGE_BRAIN_READ = 'action_brain_read';
export const MESSAGE_BRAIN_CONVERSATION = 'action_brain_conversation';
// The browser agent (lib/browserAgent.ts): the panel's answer to an approval card, over the
// answer's port, and the stop button of the agent's pill on the page.
export const MESSAGE_AGENT_APPROVAL = 'action_agent_approval';
// What the user types while the browser agent works: a change to the task, or the answer it asked for.
export const MESSAGE_AGENT_STEER = 'action_agent_steer';
export const MESSAGE_AGENT_STOP = 'action_agent_stop';
// The hand-back button of the agent's pill, when it is the user's turn on the page.
export const MESSAGE_AGENT_RESUME = 'action_agent_resume';
// Background → the offscreen page: a PDF tab's text (entrypoints/offscreen-pdf), for a page summary
// and the Claude Code bridge.
export const MESSAGE_OFFSCREEN_READ_PDF = 'action_offscreen_read_pdf';
// A PDF tab's toggle → background: the PDF's text, for its page summary (services/pageSummary.ts).
export const MESSAGE_READ_PDF_TAB = 'action_read_pdf_tab';
// Values for a form's fields, read from another open tab by the chat model (lib/formFill.ts).
export const MESSAGE_FORM_FILL_PROPOSE = 'action_form_fill_propose';
export const MESSAGE_CONTEXT_MENU_TRANSLATE_IMAGE = 'action_context_menu_translate_image';
export const MESSAGE_CONTEXT_MENU_TRANSLATE_PAGE_IMAGES = 'action_context_menu_translate_page_images';
export const MESSAGE_FRAME_TRANSLATION_STATE = 'frame_translation_state';
export const MESSAGE_CONTEXT_MENU_SUMMARIZE_PAGE = 'context_menu_summarize_page';
export const MESSAGE_CONTEXT_MENU_DESCRIBE_IMAGE = 'context_menu_describe_image';
export const MESSAGE_CONTEXT_MENU_EXTRACT_IMAGE_TEXT = 'context_menu_extract_image_text';
export const MESSAGE_CONTEXT_MENU_SELECTION_ACTION = 'context_menu_selection_action';
export const MESSAGE_CONTEXT_MENU_PREVIEW_LINK = 'context_menu_preview_link';
export const MESSAGE_CONTEXT_MENU_DRAFT_REPLY = 'context_menu_draft_reply';
// Page → background: a link's page for its preview card, then its key lines (lib/linkPreview.ts).
export const MESSAGE_FETCH_LINK_PREVIEW = 'fetch_link_preview';
export const MESSAGE_SUMMARIZE_LINK_PREVIEW = 'summarize_link_preview';
// Side panel → YouTube or Netflix tab: the captions of the video it shows (lib/youtubeTranscript.ts,
// lib/netflix/netflixTranscript.ts).
export const MESSAGE_READ_VIDEO_TRANSCRIPT = 'read_video_transcript';
// Toggle → background → the same tab's Netflix caption script, since content scripts can't message
// each other: the subtitles a page summary reads (services/pageSummary.ts).
export const MESSAGE_READ_TAB_VIDEO_TRANSCRIPT = 'read_tab_video_transcript';
// Caption overlay → background: a clicked word's meaning, and saving it to the word list.
export const MESSAGE_LOOKUP_WORD = 'lookup_word';
export const MESSAGE_SAVE_WORD = 'save_word';
// Whether Chrome's own translator writes a language. Asked of the background, as pages without https
// have no translator of their own.
export const MESSAGE_CAN_CHROME_TRANSLATE = 'can_chrome_translate';
// A youtube-nocookie.com embed → background: the video's player data from its youtube.com watch page.
export const MESSAGE_FETCH_YOUTUBE_PLAYER = 'fetch_youtube_player';
// A frame with a captioned <video> asks for the caption script (entrypoints/track-detector.content).
export const MESSAGE_INJECT_TRACK_CAPTIONS = 'inject_track_captions';
// The selection toolbar's card → background: save its answer as a memo, since content scripts
// can't reach the extension's IndexedDB.
export const MESSAGE_SAVE_MEMO = 'save_memo';

/* port */
export const PORT_STREAM_MESSAGE = 'stream_message_key';
// A chunk of YouTube captions, translated a line at a time (services/background/captionPort.ts).
export const PORT_YOUTUBE_CAPTION = 'youtube_caption';
// A card of the selection toolbar (components/SelectionToolbar): its answer comes back as {delta}
// messages, then {done} or {error} (services/background/selectionCard.ts).
export const PORT_SELECTION_CARD = 'selection_card';
// A batch of a page's paragraphs to translate: the answer comes back as one message, and the page
// disconnects when it no longer wants it, which stops the model (services/background/pageTranslationPort.ts).
export const PORT_PAGE_TRANSLATION = 'page_translation';

/* storage */
export const STORAGE_LANGUAGE = 'LANGUAGE';
export const STORAGE_TRANSLATE_TARGET_LANGUAGE = 'TRANSLATE_TARGET_LANGUAGE';
export const STORAGE_CURRENT_CHAT = 'CURRENT_CHAT';
export const STORAGE_CHAT_MODEL = 'CHAT_MODEL';
export const STORAGE_TRANSLATE_MODEL = 'TRANSLATE_MODEL';
export const STORAGE_PROVIDER_MODEL_PREFERENCES = 'PROVIDER_MODEL_PREFERENCES';
// The model list fetched from shizue.net (services/background/modelListSync.ts).
export const STORAGE_MODEL_LIST = 'MODEL_LIST';
export const STORAGE_OPENAI_KEY = 'OPENAI_KEY';
export const STORAGE_GEMINI_KEY = 'GEMINI_KEY';
export const STORAGE_ANTHROPIC_KEY = 'ANTHROPIC_KEY';
export const STORAGE_OPENROUTER_KEY = 'OPENROUTER_KEY';
export const STORAGE_OPENAI_VALIDATED = 'OPENAI_VALIDATED';
export const STORAGE_GEMINI_VALIDATED = 'GEMINI_VALIDATED';
export const STORAGE_ANTHROPIC_VALIDATED = 'ANTHROPIC_VALIDATED';
export const STORAGE_OPENROUTER_VALIDATED = 'OPENROUTER_VALIDATED';
export const STORAGE_CONNECTION_MODE = 'CONNECTION_MODE';
export const STORAGE_LOCAL_SERVER = 'LOCAL_SERVER';
export const STORAGE_CHATGPT_CONNECTION = 'CHATGPT_CONNECTION';
// OAuth tokens. Read only by the background (services/background/chatgpt.ts), never by the UI.
export const STORAGE_CHATGPT_CREDENTIALS = 'CHATGPT_CREDENTIALS';
// The Shizue app's brain (lib/brain.ts): whether the extension is connected to read it, and its
// tokens, which only the background reads (services/background/brain.ts).
export const STORAGE_BRAIN_CONNECTION = 'BRAIN_CONNECTION';
export const STORAGE_BRAIN_CREDENTIALS = 'BRAIN_CREDENTIALS';
// The copies of the open tabs that the app's chat reads (services/background/tabCopies.ts): what they
// are sealed with and which are kept. In chrome.storage.session, since when the browser is open.
export const STORAGE_TAB_COPIES = 'TAB_COPIES';
export const STORAGE_TABS_SINCE = 'TABS_SINCE';
// What the app asked for in this browser (services/background/phoneBrowser.ts): the orders taken in
// the last while, and how the work ended, until the phone was told.
export const STORAGE_PHONE_ORDERS = 'PHONE_ORDERS';
export const STORAGE_PHONE_ENDED = 'PHONE_ENDED';
export const STORAGE_USER_MEMORY = 'USER_MEMORY';
// How hard the chat model thinks: 'low', 'medium' (the model's default) or 'high' (lib/reasoning.ts).
export const STORAGE_REASONING_EFFORT = 'REASONING_EFFORT';
// Whether chat questions go with the provider's web search tool, which the model uses when it
// needs to (boolean, on by default).
export const STORAGE_WEB_SEARCH = 'WEB_SEARCH';
// The models whose provider turned down the web search tool, and when (lib/webSearchRefusal.ts).
// In chrome.storage.session, read only by the background.
export const STORAGE_WEB_SEARCH_REFUSALS = 'WEB_SEARCH_REFUSALS';
// The browser agent: sites the user allowed it for good (string[]), tips kept per site
// (AgentSiteTips), and whether it works in a tab of its own behind the user's (boolean).
export const STORAGE_AGENT_ALLOWED_SITES = 'AGENT_ALLOWED_SITES';
export const STORAGE_AGENT_SITE_TIPS = 'AGENT_SITE_TIPS';
export const STORAGE_AGENT_BACKGROUND = 'AGENT_BACKGROUND';
export const STORAGE_AUTO_MEMORY = 'AUTO_MEMORY';
// What was typed in each chat box and not sent yet (lib/chatDrafts.ts).
export const STORAGE_CHAT_DRAFTS = 'CHAT_DRAFTS';
export const STORAGE_GLOBAL_STATE = 'GLOBAL_STATE';
export const STORAGE_THEME = 'THEME';
export const STORAGE_SHOW_TOGGLE = 'SHOW_TOGGLE';
export const STORAGE_TOGGLE_Y_POSITION = 'TOGGLE_Y_POSITION';
export const STORAGE_SHOW_YOUTUBE_CAPTION_TOGGLE = 'SHOW_YOUTUBE_CAPTION_TOGGLE';
export const STORAGE_CAPTION_DISPLAY = 'CAPTION_DISPLAY';
export const STORAGE_CAPTION_STYLE = 'CAPTION_STYLE';
export const STORAGE_CAPTION_WORD_HIGHLIGHT = 'CAPTION_WORD_HIGHLIGHT';
export const STORAGE_USE_YOUTUBE_KEYBOARD_NAVIGATE = 'USE_YOUTUBE_KEYBOARD_NAVIGATE';
export const STORAGE_YOUTUBE_CAPTION_SIZE_RATIO = 'YOUTUBE_CAPTION_SIZE_RATIO';
// Where YouTube captions were dragged to (lib/captionMove.ts), for every video.
export const STORAGE_YOUTUBE_CAPTION_POSITION = 'YOUTUBE_CAPTION_POSITION';
export const STORAGE_YOUTUBE_AUTO_ACTIVATE = 'YOUTUBE_AUTO_ACTIVATE';
export const STORAGE_SHOW_TWITCH_CAPTION_TOGGLE = 'SHOW_TWITCH_CAPTION_TOGGLE';
export const STORAGE_TWITCH_CAPTION_SOURCE = 'TWITCH_CAPTION_SOURCE';
export const STORAGE_TWITCH_CHANNEL_LANGUAGE = 'TWITCH_CHANNEL_LANGUAGE';
export const STORAGE_SPEECH_RECOGNITION_CONSENT = 'SPEECH_RECOGNITION_CONSENT';
export const STORAGE_TWITCH_CHROME_TRANSLATION = 'TWITCH_CHROME_TRANSLATION';
export const STORAGE_YOUTUBE_CHANNEL_LANGUAGE = 'YOUTUBE_CHANNEL_LANGUAGE';
export const STORAGE_SHOW_NETFLIX_CAPTION_TOGGLE = 'SHOW_NETFLIX_CAPTION_TOGGLE';
export const STORAGE_NETFLIX_CAPTION_DISPLAY = 'NETFLIX_CAPTION_DISPLAY';
export const STORAGE_NETFLIX_AUTO_ACTIVATE = 'NETFLIX_AUTO_ACTIVATE';
export const STORAGE_TOGGLE_HIDDEN_SITE_LIST = 'TOGGLE_HIDDEN_SITE_LIST';
// The selection toolbar (hooks/selectionToolbar.ts): whether selecting text shows it, how and where,
// what Alt selects under the mouse, whether it translates text being read right away, whether Chrome's
// own translator does that for a word, the language text being written is translated into, and the
// sites it is off on.
export const STORAGE_SELECTION_TOOLBAR = 'SELECTION_TOOLBAR';
export const STORAGE_SELECTION_TOOLBAR_MODE = 'SELECTION_TOOLBAR_MODE';
export const STORAGE_SELECTION_TOOLBAR_SCOPE = 'SELECTION_TOOLBAR_SCOPE';
export const STORAGE_SELECTION_TOOLBAR_ALT_UNIT = 'SELECTION_TOOLBAR_ALT_UNIT';
export const STORAGE_SELECTION_TOOLBAR_ALT_TRANSLATE = 'SELECTION_TOOLBAR_ALT_TRANSLATE';
export const STORAGE_SELECTION_TOOLBAR_ALT_CHROME = 'SELECTION_TOOLBAR_ALT_CHROME';
export const STORAGE_SELECTION_WRITE_LANGUAGE = 'SELECTION_WRITE_LANGUAGE';
export const STORAGE_SELECTION_TOOLBAR_HIDDEN_SITES = 'SELECTION_TOOLBAR_HIDDEN_SITES';
export const STORAGE_PAGE_TRANSLATION_MODE = 'PAGE_TRANSLATION_MODE';
// The sites, by hostname, whose every page translates itself as it opens (components/Toggle).
export const STORAGE_AUTO_TRANSLATE_SITES = 'AUTO_TRANSLATE_SITES';
// Page translation sends emails, phone numbers, card numbers and API keys as placeholders (on unless false).
export const STORAGE_TRANSLATION_MASK_PRIVATE = 'TRANSLATION_MASK_PRIVATE';
// The sentence style page translation writes Korean and Japanese in, per language (lib/translationTone.ts).
export const STORAGE_TRANSLATION_TONE = 'TRANSLATION_TONE';
// Who page translation writes as and its fixed terms, for all sites and single ones (lib/translationGuide.ts).
export const STORAGE_TRANSLATION_GUIDE = 'TRANSLATION_GUIDE';
// How translations on a page look: opacity, size, color and font (lib/translationLook.ts).
export const STORAGE_TRANSLATION_LOOK = 'TRANSLATION_LOOK';
// chrome.storage.session: the tab showing the panel page where there is no side panel, and the page
// tab it was last opened from.
export const STORAGE_PANEL_TAB = 'PANEL_TAB';
export const STORAGE_PANEL_SOURCE_TAB = 'PANEL_SOURCE_TAB';
// The agent bridge (services/background/nativeBridge.ts): what it did lately and the tabs it opened
// itself, in chrome.storage.session, and the tabs whose pill the user stopped it in, in
// chrome.storage.local so they stay stopped when the extension reloads.
export const STORAGE_BRIDGE_LOG = 'BRIDGE_LOG';
export const STORAGE_BRIDGE_PAUSED_TABS = 'BRIDGE_PAUSED_TABS';
export const STORAGE_BRIDGE_OPENED_TABS = 'BRIDGE_OPENED_TABS';

/* parameters */
export const STREAM_FLUSH_THRESHOLD_0 = 5;
export const STREAM_FLUSH_THRESHOLD_1 = 10;
// Page text is re-sent with every follow-up turn, so bound its size (~25-35K tokens).
export const SUMMARY_PAGE_TEXT_MAX_CHARS = 100_000;
// Custom instructions go with every chat request, so bound them too (up to ~1,500 tokens).
export const CUSTOM_INSTRUCTIONS_MAX_CHARS = 1_500;
// Tabs, files and pasted text attached to one chat message share SUMMARY_PAGE_TEXT_MAX_CHARS.
export const MAX_ATTACHED_TABS = 5;
// Pasting more than this into the chat box attaches it like a file instead.
export const LONG_PASTE_CHARS = 2_000;

/* selection actions: context menu item IDs, also used as ActionTypes */
export const SELECTION_ACTION_TYPES = [
  'translateSelection',
  'explainSelection',
  'summarizeSelection',
  'fixGrammarSelection',
  // A term or name, explained by the passages of the page that mention it (lib/xray.ts).
  'xraySelection',
] as const;

export type SelectionActionType = (typeof SELECTION_ACTION_TYPES)[number];

export const isSelectionActionType = (value: unknown): value is SelectionActionType =>
  SELECTION_ACTION_TYPES.includes(value as SelectionActionType);
