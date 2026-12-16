import { useEffect, useRef } from 'react';
import { enqueueMathJaxTypeset, isMathJaxReady, onMathJaxReady } from '../../utils/mathjax';
import { CbtTheme } from '../../types/cbtVault';

interface MathTextProps {
  text: string;
  theme?: CbtTheme;
  className?: string;
  inline?: boolean;
}

/**
 * XSS-safe, React-reconciliation-safe MathJax text renderer.
 * Imperatively populates textContent inside an isolated container node so React
 * never conflicts with MathJax's DOM mutations, and re-typesets cleanly on text or theme changes.
 */
export function MathText({ text, theme, className = '', inline = false }: MathTextProps) {
  const containerRef = useRef<HTMLSpanElement | HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const renderContent = () => {
      if (!el.isConnected) return;
      // Clear safely without innerHTML (XSS-safe)
      while (el.firstChild) {
        el.removeChild(el.firstChild);
      }

      const normalized = text ?? '';
      if (inline) {
        el.appendChild(document.createTextNode(normalized));
      } else {
        const lines = normalized.split('\n');
        lines.forEach((line, idx) => {
          if (idx > 0) {
            el.appendChild(document.createElement('br'));
          }
          el.appendChild(document.createTextNode(line));
        });
      }

      if (isMathJaxReady()) {
        void enqueueMathJaxTypeset(el);
      }
    };

    renderContent();

    // If MathJax loads asynchronously after initial mount, typeset once ready
    const unsubscribe = onMathJaxReady(() => {
      renderContent();
    });

    return () => {
      unsubscribe();
    };
  }, [text, theme, inline]);

  if (inline) {
    return (
      <span
        ref={containerRef as React.RefObject<HTMLSpanElement>}
        className={`cbt-math-root ${className}`}
      />
    );
  }

  return (
    <div
      ref={containerRef as React.RefObject<HTMLDivElement>}
      className={`cbt-math-root leading-relaxed break-words ${className}`}
    />
  );
}
