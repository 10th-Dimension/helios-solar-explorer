'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';

/** A plain disclosure of ordinary controls, not an ARIA menu. */
export function ScenePopover({
  label,
  open,
  onOpenChange,
  children,
  cameraGuide = false,
  inline = false,
}: {
  label: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  cameraGuide?: boolean;
  inline?: boolean;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open || inline) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        onOpenChange(false);
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [open, onOpenChange, inline]);
  return (
    <div
      className={`scene-popover${cameraGuide ? ' camera-guide' : ''}${inline ? ' scene-popover-inline' : ''}`}
      onBlur={(event) => {
        if (
          cameraGuide &&
          open &&
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          onOpenChange(false);
      }}
      data-open={cameraGuide ? open : undefined}
      ref={root}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open || inline) return;
        event.preventDefault();
        event.stopPropagation();
        onOpenChange(false);
        button.current?.focus();
      }}
    >
      <button
        ref={button}
        type="button"
        hidden={inline}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => onOpenChange(!open)}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 12 12"
          className={open ? 'is-open' : ''}
        >
          <path d="m3 4.5 3 3 3-3" />
        </svg>
        {label}
      </button>
      <div
        id={id}
        className="scene-popover-panel"
        hidden={!open && !inline}
        role={cameraGuide ? 'region' : undefined}
        aria-label={cameraGuide ? 'Camera controls' : undefined}
        onWheel={cameraGuide ? (event) => event.stopPropagation() : undefined}
      >
        {children}
      </div>
    </div>
  );
}
