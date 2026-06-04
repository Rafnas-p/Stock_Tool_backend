/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_INTEL_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
