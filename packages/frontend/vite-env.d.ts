/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
  readonly VITE_WS_URL: string;
  readonly VITE_APP_TITLE: string;
  readonly VITE_APP_VERSION: string;
  readonly VITE_ENABLE_DEBUG_MODE: string;
  readonly VITE_ENABLE_MOCK_DATA: string;
  readonly VITE_DEFAULT_PAGE_SIZE: string;
  readonly VITE_MAX_SELECTION_SIZE: string;
  readonly VITE_PROGRESS_UPDATE_INTERVAL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare const __APP_VERSION__: string;