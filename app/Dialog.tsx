"use client";
import { useEffect, useRef, useState } from "react";
// 업무 입력, 재인증, 카메라 창이 열리면 키보드 초점을 창 안에 유지한다.
export function useModal(active = true) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const modal = ref.current;
    if (!active || !modal) return;
    const previous = document.activeElement as HTMLElement | null;
    const controls = () =>
      Array.from(
        modal.querySelectorAll<HTMLElement>(
          "a[href], button:enabled, input:enabled, select:enabled, summary",
        ),
      ).filter((el) => el.getClientRects().length);
    (
      modal.querySelector<HTMLElement>('[name="scan"], [name="answer"]') ||
      controls()[0]
    )?.focus();
    function trap(event: KeyboardEvent) {
      if (event.key !== "Tab") return;
      const list = controls();
      if (!list.length) return;
      const next = event.shiftKey ? list.at(-1) : list[0];
      const last = event.shiftKey ? list[0] : list.at(-1);
      if (
        document.activeElement === last ||
        !modal?.contains(document.activeElement)
      ) {
        event.preventDefault();
        next?.focus();
      }
    }
    document.addEventListener("keydown", trap);
    return () => {
      document.removeEventListener("keydown", trap);
      previous?.focus({ preventScroll: true });
    };
  }, [active]);
  return ref;
}
// 브라우저 기본 alert·confirm·prompt 대신 앱 톤에 맞춘 확인 창을 띄운다.
type Request = {
  kind: "notice" | "confirm" | "ask";
  message: string;
  initial?: string;
  secret?: boolean;
  done: (v: any) => void;
};
let show: ((r: Request) => void) | null = null;
const queue: Request[] = [];
function open(r: Request) {
  if (show) show(r);
  else queue.push(r);
}
export const notice = (message: string) =>
  new Promise<void>((done) => open({ kind: "notice", message, done }));
export const confirmBox = (message: string) =>
  new Promise<boolean>((done) => open({ kind: "confirm", message, done }));
export const ask = (message: string, initial = "", secret = false) =>
  new Promise<string | null>((done) =>
    open({ kind: "ask", message, initial, secret, done }),
  );
export function DialogHost() {
  const [list, set] = useState<Request[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    show = (r) => set((x) => [...x, r]);
    if (queue.length) set((x) => [...x, ...queue.splice(0)]);
    return () => {
      show = null;
    };
  }, []);
  const r = list[0];
  const modal = useModal(!!r);
  useEffect(() => {
    if (r) (input.current || ok.current)?.focus();
  }, [r]);
  if (!r) return null;
  const close = (value) => {
    set((x) => x.slice(1));
    r.done(value);
  };
  const cancel = () =>
    close(r.kind === "ask" ? null : r.kind === "confirm" ? false : undefined);
  return (
    <div
      className="modal dialog"
      ref={modal}
      onKeyDown={(e) => {
        if (e.key === "Escape") cancel();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) cancel();
      }}
    >
      <form
        className="panel"
        role={r.kind === "notice" ? "alertdialog" : "dialog"}
        aria-modal="true"
        aria-label={r.message}
        onSubmit={(e) => {
          e.preventDefault();
          close(
            r.kind === "ask"
              ? input.current?.value || ""
              : r.kind === "confirm"
                ? true
                : undefined,
          );
        }}
      >
        <span className="dialogIcon" aria-hidden="true">
          <img
            src="/brand/identity/favicon.svg"
            alt=""
            width={26}
            height={26}
          />
        </span>
        <p>{r.message}</p>
        {r.kind === "ask" && (
          <input
            ref={input}
            name="answer"
            type={r.secret ? "password" : "text"}
            defaultValue={r.initial}
            autoComplete="off"
            aria-label={r.message}
          />
        )}
        <div className="actions">
          {r.kind !== "notice" && (
            <button type="button" className="soft" onClick={cancel}>
              취소
            </button>
          )}
          <button ref={ok} className="btn">
            확인
          </button>
        </div>
      </form>
    </div>
  );
}
