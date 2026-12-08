// Short messages that come and go at the bottom of the window: shadcn's toast, on Radix's, which announces each one
// politely, pauses while hovered or focused, closes on a swipe or Escape, and has its own landmark (F8 reaches it).
// Floats on the raised shadow, styled with the dashboard's tokens.
import { Toast as Primitive } from "radix-ui";
import type { ReactNode } from "react";

/** How long a toast stays unless it says otherwise, in milliseconds: time to read a short message and a preview. */
const TOAST_MS = 6000;

export function ToastProvider({ children }: { readonly children: ReactNode }) {
  return (
    <Primitive.Provider swipeDirection="right" duration={TOAST_MS}>
      {children}
      <Primitive.Viewport className="fixed right-0 bottom-0 z-30 flex w-screen max-w-preset-menu flex-col gap-3 p-5" />
    </Primitive.Provider>
  );
}

export function Toast({
  open,
  onOpenChange,
  title,
  children,
  duration,
}: {
  /** How long it stays, in milliseconds: the provider's TOAST_MS unless given. */
  readonly duration?: number;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <Primitive.Root
      open={open}
      onOpenChange={onOpenChange}
      {...(duration === undefined ? {} : { duration })}
      className="toast-motion flex flex-col gap-3 rounded-lg border border-border bg-card p-4 text-text shadow-2"
    >
      <div className="flex items-start justify-between gap-3">
        <Primitive.Title className="type-label">{title}</Primitive.Title>
        <Primitive.Close
          aria-label="Close"
          className="flex size-touch shrink-0 cursor-pointer wide:size-round items-center justify-center rounded-full text-muted"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
            className="size-5"
          >
            <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
          </svg>
        </Primitive.Close>
      </div>
      <Primitive.Description asChild>
        <div className="flex flex-col gap-3">{children}</div>
      </Primitive.Description>
    </Primitive.Root>
  );
}
