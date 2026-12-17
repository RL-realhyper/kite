export const insideKite = typeof location !== 'undefined' && location.protocol === 'chrome:';

export const demo = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_KITE_DEMO === '1';
