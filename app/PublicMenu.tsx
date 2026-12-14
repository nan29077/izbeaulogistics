"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export default function PublicMenu({ children }: { children: ReactNode }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function closeOnDesktop() {
      if (!trigger.current?.getClientRects().length) drawer.current?.close();
    }
    window.addEventListener("resize", closeOnDesktop);
    return () => window.removeEventListener("resize", closeOnDesktop);
  }, [open]);

  return (
    <>
      <button
        type="button"
        className="publicMenuToggle"
        ref={trigger}
        aria-label="메뉴 열기"
        aria-controls="publicMenu"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          drawer.current?.showModal();
          setOpen(true);
        }}
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M3 5.5h18M3 12h18M3 18.5h18" />
        </svg>
      </button>
      <dialog
        ref={drawer}
        id="publicMenu"
        className="publicDrawer"
        aria-label="서비스 메뉴"
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (
            event.target === event.currentTarget ||
            (event.target as Element).closest("a")
          )
            event.currentTarget.close();
        }}
      >
        <div className="drawerBody">
          <div className="drawerTop">
            <strong>메뉴</strong>
            <button
              type="button"
              aria-label="메뉴 닫기"
              onClick={() => drawer.current?.close()}
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M5 5l14 14M5 19 19 5" />
              </svg>
            </button>
          </div>
          {open && children}
        </div>
      </dialog>
    </>
  );
}
