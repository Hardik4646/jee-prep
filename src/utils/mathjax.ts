// Singleton promise-queued MathJax 3 typesetter.
// Prevents concurrent typesetPromise() race conditions and guards against uninitialized window.MathJax.

interface MathJaxGlobal {
  typesetPromise?: (elements?: HTMLElement[]) => Promise<void>;
  typesetClear?: (elements?: HTMLElement[]) => void;
  startup?: {
    promise?: Promise<void>;
  };
}

declare global {
  interface Window {
    MathJax?: MathJaxGlobal;
  }
}

let typesetQueue: Promise<void> = Promise.resolve();

export function isMathJaxReady(): boolean {
  return Boolean(
    typeof window !== 'undefined' &&
      window.MathJax &&
      typeof window.MathJax.typesetPromise === 'function'
  );
}

/**
 * Enqueues a single DOM element for MathJax typesetting through a strict serial promise queue.
 * Never invokes typesetPromise() concurrently.
 */
export function enqueueMathJaxTypeset(element: HTMLElement | null): Promise<void> {
  if (!element || typeof window === 'undefined') {
    return Promise.resolve();
  }

  typesetQueue = typesetQueue
    .then(async () => {
      if (!element.isConnected) return;
      const mj = window.MathJax;
      if (!mj || typeof mj.typesetPromise !== 'function') return;

      try {
        if (mj.startup?.promise) {
          await mj.startup.promise;
        }
        if (!element.isConnected) return;
        if (typeof mj.typesetClear === 'function') {
          mj.typesetClear([element]);
        }
        await mj.typesetPromise([element]);
      } catch {
        // Gracefully ignore typesetting errors on malformed TeX or detached nodes
      }
    })
    .catch(() => {
      // Keep the promise queue alive even if a single render fails
    });

  return typesetQueue;
}

export function onMathJaxReady(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback();
  window.addEventListener('mathjax-ready', handler);
  return () => window.removeEventListener('mathjax-ready', handler);
}
