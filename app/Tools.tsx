"use client";
import { useEffect, useState, useRef } from "react";
import { ask, useModal } from "./Dialog";
export function Camera({ accept, close, warn }) {
  const modal = useModal();
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let stream: MediaStream | undefined,
      alive = true,
      frame = 0;
    async function start() {
      try {
        const Detector = (window as any).BarcodeDetector;
        if (!Detector) throw Error();
        const detector = new Detector();
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (!alive) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        video.current!.srcObject = stream;
        await video.current!.play();
        async function scan() {
          if (!video.current || !alive) return;
          const result = await detector.detect(video.current).catch(() => []);
          if (!alive) return;
          if (result.length) {
            accept(result[0].rawValue);
            close();
          } else frame = requestAnimationFrame(scan);
        }
        await scan();
      } catch {
        if (alive) {
          warn(
            "카메라를 사용할 수 없습니다. 스캐너 또는 직접 입력을 사용하세요.",
          );
          close();
        }
      }
    }
    start();
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  return (
    <div
      className="modal"
      ref={modal}
      role="dialog"
      aria-label="카메라 스캔"
      aria-modal="true"
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <div className="panel">
        <video muted playsInline ref={video} style={{ width: "100%" }} />
        <button className="soft" onClick={close}>
          스캔 취소
        </button>
      </div>
    </div>
  );
}
export function Labels({ run, data, p, doc, warn }) {
  const [url, show] = useState(""),
    [code, set] = useState(p?.sku || "");
  const choices = [
    ...new Set(
      [
        p?.sku,
        ...(p?.barcodes || []),
        ...data.locations,
        ...data.boxes
          .filter((b) => !doc || b.doc === doc.id)
          .flatMap((b) => [b.id, b.tracking]),
      ].filter(Boolean),
    ),
  ];
  if (
    data.me.partner ||
    !["superadmin", "logistics", "warehouse"].includes(data.me.template)
  )
    return null;
  return (
    <details>
      <summary>라벨 미리보기와 인쇄</summary>
      <div className="actions">
        <select
          value={code}
          onChange={(e) => {
            set(e.target.value);
            show("");
          }}
          aria-label="라벨 값"
        >
          {choices.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button
          className="soft"
          onClick={async () => {
            const r = await run("라벨", { code });
            if (r) show(r.src);
          }}
        >
          미리보기
        </button>
      </div>
      {url && (
        <div className="printLabel">
          <img src={url} alt={code} />
          <p>{code}</p>
          <button
            className="btn"
            onClick={async () => {
              const note = await ask("출력 사유를 입력하세요");
              if (!note) return;
              if (await run("라벨 인쇄", { code, note })) {
                document.body.classList.add("printing");
                window.print();
                document.body.classList.remove("printing");
              }
            }}
          >
            인쇄
          </button>
        </div>
      )}
    </details>
  );
}
