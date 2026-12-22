declare module '*/engine/shield/hide.js' {
  const hide: (page: Window) => (parts: string[]) => number;
  export default hide;
}

declare module '*/engine/shield/picker.js' {
  const pick: (page: Window) => (place: { x: number; y: number } | null) => void;
  export default pick;
}
