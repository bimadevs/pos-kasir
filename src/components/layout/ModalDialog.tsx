import { useLayoutEffect, useRef, type ComponentPropsWithoutRef } from "react";

type ModalDialogProps = Omit<ComponentPropsWithoutRef<"dialog">, "open" | "onCancel"> & {
  onDismiss?: () => void;
};

export function ModalDialog({ className = "", onDismiss, onKeyDown, ...props }: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-dialog-focus]:not(:disabled)")?.focus();
    return () => {
      const parent = dialog.parentElement?.closest<HTMLDialogElement>("dialog[open]");
      dialog.close();
      if (parent && !parent.contains(document.activeElement)) {
        parent.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
      }
    };
  }, []);

  return (
    <dialog
      {...props}
      ref={dialogRef}
      className={`app-dialog ${className}`}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onDismiss?.();
      }}
      onKeyDown={(event) => {
        if (!(event.target instanceof Element) || event.target.closest("dialog") !== event.currentTarget) return;
        if (event.key === "Tab") {
          const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
            "button, input, select, textarea, a[href], summary, [tabindex]",
          )).filter((control) =>
            control.closest("dialog") === event.currentTarget
            && control.tabIndex >= 0
            && !control.matches(":disabled")
            && control.getClientRects().length > 0
          );
          const first = controls[0];
          const last = controls[controls.length - 1];
          if (event.shiftKey ? event.target === first : event.target === last) {
            event.preventDefault();
            (event.shiftKey ? last : first)?.focus();
          }
        }
        onKeyDown?.(event);
      }}
    />
  );
}
