/// <reference types="vite/client" />

interface RuntimeConfig {
  apiUrl: string;
}

declare global {
  interface Window {
    __FIRLIX_CONFIG__?: RuntimeConfig;
  }
}

export {};
