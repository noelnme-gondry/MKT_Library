"use client";
import React, { useRef } from "react";
import { Dialog } from "radix-ui";

// Use inside the visible header with hasVisibleTitle. Radix links its id to
// the dialog. Existing callers can keep a plain label or an external heading.
export const ModalTitle = Dialog.Title;

// Radix uses preventScroll for wraparound. Opt in only when the panel itself scrolls.
function revealPanelFocus({ currentTarget: panel, target }) {
  if (!panel.contains(target) || panel.scrollHeight <= panel.clientHeight) return;
  const bounds = panel.getBoundingClientRect();
  const control = target.getBoundingClientRect();
  if (control.top < bounds.top) panel.scrollTop += control.top - bounds.top - 8;
  else if (control.bottom > bounds.bottom) panel.scrollTop += control.bottom - bounds.bottom + 8;
}

// Shared dialog behavior comes from Radix: body portal, focus containment,
// focus restoration, Escape handling, and scroll locking. Callers continue to
// own the existing visual classes and styles.
export default function ModalDialog({
  open,
  onClose,
  ariaLabel = "Dialog",
  hasVisibleTitle = false,
  ariaLabelledBy,
  ariaDescribedBy,
  initialFocusRef,
  returnFocusRef,
  overlayClassName = "",
  panelClassName = "",
  overlayStyle,
  panelStyle,
  scrollFocusedControl = false,
  closeOnBackdrop = true,
  closeOnEscape = true,
  children,
}) {
  const previousFocusRef = useRef(null);
  const handleOpenChange = (nextOpen) => {
    if (!nextOpen) onClose?.();
  };

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay
          className={overlayClassName || undefined}
          style={overlayStyle}
          onPointerDown={(event) => {
            if (closeOnBackdrop && event.target === event.currentTarget) onClose?.();
          }}
        >
          <Dialog.Content
            className={panelClassName || undefined}
            style={panelStyle}
            onFocusCapture={scrollFocusedControl ? revealPanelFocus : undefined}
            {...(hasVisibleTitle ? {} : {
              "aria-label": ariaLabelledBy ? undefined : ariaLabel,
              "aria-labelledby": ariaLabelledBy || undefined,
            })}
            aria-describedby={ariaDescribedBy || undefined}
            onOpenAutoFocus={(event) => {
              previousFocusRef.current = document.activeElement;
              const initialFocus = initialFocusRef?.current;
              if (!initialFocus) return;
              event.preventDefault();
              initialFocus.focus();
            }}
            onCloseAutoFocus={(event) => {
              const previousFocus = returnFocusRef?.current || previousFocusRef.current;
              if (!previousFocus?.isConnected || typeof previousFocus.focus !== "function") return;
              event.preventDefault();
              previousFocus.focus();
              previousFocusRef.current = null;
            }}
            onEscapeKeyDown={(event) => {
              if (!closeOnEscape) event.preventDefault();
            }}
            onPointerDownOutside={(event) => {
              if (!closeOnBackdrop) event.preventDefault();
            }}
          >
            {!hasVisibleTitle && <Dialog.Title className="sr-only">{ariaLabel}</Dialog.Title>}
            {children}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
