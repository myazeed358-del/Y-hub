// Ensure pdfjs-dist@6 (ES2025 Iterator helpers) loads cleanly on Node 20 runtimes
// while remaining a no-op on Node 22+ / Node 24.
if (typeof (globalThis as { Iterator?: unknown }).Iterator === 'undefined') {
  class IteratorPolyfill {}
  (globalThis as { Iterator?: unknown }).Iterator = IteratorPolyfill;
}
