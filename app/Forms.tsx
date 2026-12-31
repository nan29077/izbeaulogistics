"use client";
import { useState, useRef, useEffect } from "react";
import { Avatar, values } from "./Client";
import { ask, confirmBox, useModal } from "./Dialog";
import { share as publicCard } from "./share";
import { decodeText } from "../lib/text.mjs";
export const imageFile = (f: File, video = false) =>
  new Promise<string>((ok, no) => {
    if (
      !f ||
      f.size > 4000000 ||
      (!["image/png", "image/jpeg", "image/webp"].includes(f.type) &&
        !(video && f.type === "video/mp4"))
    )
      return no(Error("4MB 이하의 PNG, JPEG, WebP 파일을 선택하세요"));
    const reader = new FileReader();
    reader.onload = () => ok(String(reader.result));
    reader.onerror = () => no(Error("파일 읽기 실패"));
    reader.readAsDataURL(f);
  });
export function authPrompt(me) {
  return ask(
    me.id === "superadmin"
      ? "시연 재인증 · 최고관리자 이름을 입력하세요"
      : "현재 비밀번호를 입력하세요",
    "",
    me.id !== "superadmin",
  );
}
export function goInvite(r) {
  if (r?.raw) location.assign("/admin/accounts/" + r.id + "/invite#" + r.raw);
}
export function Register({ data, run }) {
  const [role, change] = useState("brand-a");
  const [brand, choose] = useState("A");
  const submit = async (e) => {
    e.preventDefault();
    const f = values(e);
    const rights = new FormData(e.currentTarget).getAll("권한").join(" ");
    if (
      !(await confirmBox(
        [
          f.name,
          f.email,
          f.company,
          data.roles.find((x) => x.id === role).name,
          data.brands.find((x) => x.id === brand)?.name || "전체",
          f.warehouse === "*" ? "전체 센터" : f.warehouse || "1센터",
          role === "brand-viewer" ? "조회" : rights,
          "동일 이메일은 기존 계정의 범위를 확인해 추가합니다.",
        ].join(" · "),
      ))
    )
      return;
    const auth = await authPrompt(data.me);
    if (auth === null) return;
    const r = await run("계정 등록", {
      ...f,
      rights,
      confirm: auth,
    });
    if (r?.raw) goInvite(r);
  };
  return (
    <form className="entry" onSubmit={submit}>
      <h1>계정 등록</h1>
      <p>사용할 역할과 업무 범위를 먼저 지정하세요.</p>
      <section className="panel">
        <div className="pair">
          <label>
            담당자
            <input name="name" required placeholder="정서윤" />
          </label>
          <label>
            로그인 이메일
            <input
              type="email"
              name="email"
              required
              placeholder="brand.a@example.com"
            />
          </label>
          <label>
            계정 유형
            <select
              name="template"
              value={role}
              onChange={(e) => {
                change(e.target.value);
                choose(e.target.value.startsWith("brand") ? "A" : "*");
              }}
            >
              {data.roles
                .filter((r) => r.id !== "brand-b")
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            소속 회사
            <input name="company" placeholder="A유통" required />
          </label>
          <label>
            담당 브랜드
            <select
              name="brand"
              value={brand}
              onChange={(e) => choose(e.target.value)}
            >
              {!role.startsWith("brand") && (
                <option value="*">전체 브랜드</option>
              )}
              {role !== "superadmin" &&
                data.brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            사용 기한
            <input
              name="until"
              type="text"
              placeholder="계약 종료일까지"
              onFocus={(e) => (e.target.type = "date")}
              onBlur={(e) => {
                if (!e.target.value) e.target.type = "text";
              }}
            />
          </label>
        </div>
        <details>
          <summary>
            {role === "brand-viewer"
              ? "조회만 허용합니다."
              : role.startsWith("brand")
                ? "입고 신청, 재고·출고·CS 조회 및 요청 회신 권한을 부여합니다."
                : "연락처와 1센터 업무 권한 설정"}
          </summary>
          <label>
            연락처
            <input name="phone" type="tel" />
          </label>
          <label>
            허용 센터
            <select name="warehouse" defaultValue="1센터">
              {(data.centers || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value="*">전체 센터</option>
            </select>
          </label>
          <div className="actions">
            {["조회", "등록", "변경", "승인", "내보내기"].map((x) => (
              <label key={role + x}>
                <input
                  type="checkbox"
                  value={x}
                  defaultChecked={role !== "brand-viewer" || x === "조회"}
                  disabled={role === "brand-viewer"}
                  name="권한"
                />
                {x}
              </label>
            ))}
          </div>
        </details>
      </section>
      <div className="between">
        <a className="back" href="/admin?menu=계정·권한">
          돌아가기
        </a>
        <button className="btn">등록 후 안내문 보기</button>
      </div>
    </form>
  );
}
export function Invite({ data, run, path, warn }) {
  const id = path.split("/")[3],
    user = data.accounts.find((x) => x.id === id);
  const [raw, set] = useState(""),
    [share, show] = useState(false);
  const modal = useModal(share);
  useEffect(() => {
    if (location.hash) set(location.hash.slice(1));
    history.replaceState(null, "", path);
  }, []);
  if (!user) return <p>계정을 확인할 수 없습니다.</p>;
  const g = user.grants[0],
    brand =
      data.brands.find((b) => b.id === g.brand)?.name ||
      user.company ||
      "전체 운영",
    role = data.roles.find((x) => x.id === g.template).name;
  const title = brand + " " + role + " 계정이 준비되었습니다.",
    login = location.origin + "/login",
    link = location.origin + "/activate#" + raw,
    end = user.end
      ? new Date(user.end).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })
      : "회수 또는 만료";
  const msg = [
    "이즈뷰 물류다",
    title,
    "로그인 아이디 " + user.email,
    "로그인 " + login,
    "최초 접속 " + link,
    "기한 " + end,
    "등록된 이메일 인증 후 본인 비밀번호를 설정해 주세요.",
  ].join("\n");
  const valid = !!raw && user.end > Date.now() && !user.active;
  const log = (event) => run("공유 기록", { id, event });
  const cancelShare = () => {
    show(false);
    log("공유 취소");
  };
  return (
    <section className="invite">
      <div className="between">
        <h1>계정 안내</h1>
        <b className="pink">
          {user.active ? "활성화 완료" : user.end ? "활성화 대기" : "회수됨"}
        </b>
      </div>
      <p>전달할 계정과 수신자를 확인한 뒤 공유 방식을 선택하세요.</p>
      <div className="panel">
        <h3>{title}</h3>
        <dl>
          <dt>아이디</dt>
          <dd>
            <strong>{user.email}</strong>
          </dd>
          <dt>접속 주소</dt>
          <dd>
            <a href={login}>{login}</a>
          </dd>
          <dt>최초 접속</dt>
          <dd>개인별 일회용 링크　 /　 {end}까지</dd>
          <dt>활성화 방법</dt>
          <dd>이메일 확인 후 본인 비밀번호 설정</dd>
        </dl>
        <p>시연 전용입니다. 실제 발송은 하지 않습니다.　전달 미확인</p>
      </div>
      <div className="pair">
        <button
          className="btn"
          disabled={!valid}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(msg);
              await log("안내문 복사");
              warn("계정 안내문을 복사했습니다. 전달 미확인");
            } catch {
              warn("복사 권한을 확인하세요");
            }
          }}
        >
          계정 안내문 복사
        </button>
        <button
          className="btn kakao"
          disabled={!valid}
          onClick={() => {
            show(true);
            log("공유창 열기");
          }}
        >
          카카오톡으로 공유
        </button>
      </div>
      {share && (
        <div
          className="modal"
          ref={modal}
          role="dialog"
          aria-modal="true"
          aria-label="카카오톡 시연 미리보기"
          onKeyDown={(e) => {
            if (e.key === "Escape") cancelShare();
          }}
        >
          <section className="panel">
            <h2>카카오톡 시연 미리보기</h2>
            <a className="shareCard" href="/" target="_blank" rel="noreferrer">
              <img
                src={publicCard.image}
                width={publicCard.width}
                height={publicCard.height}
                alt={publicCard.alt}
              />
              <strong>{publicCard.title}</strong>
              <span>{publicCard.description}</span>
            </a>
            <details>
              <summary>수신자용 안내문 보기</summary>
              <pre>{msg}</pre>
            </details>
            <p>시연 화면입니다. 실제 발송은 하지 않습니다.</p>
            <button className="soft" onClick={cancelShare}>
              공유 취소
            </button>
          </section>
        </div>
      )}
      <div className="between">
        <a href="/admin">전체 현황으로</a>
        {valid && <a href={link}>받는 사람의 첫 접속 화면　&gt;</a>}
      </div>
      {!user.active && (
        <details>
          <summary>초대 재발급 · 회수 · 이력</summary>
          <p>
            페이지를 다시 열면 기존 링크는 표시되지 않습니다. 재발급하면 이전
            링크가 만료됩니다.
          </p>
          {["재발급", "회수"].map((a) => (
            <button
              className="soft"
              key={a}
              onClick={async () => {
                const auth = await authPrompt(data.me);
                if (auth === null) return;
                const r = await run(a, { id, confirm: auth });
                if (r) set(r.raw || "");
              }}
            >
              {a}
            </button>
          ))}
          {user.logs?.map((x, i) => (
            <p key={i}>
              {x.at} · {x.event}
            </p>
          ))}
        </details>
      )}
    </section>
  );
}
export function Profile({ data, run, warn }) {
  const m = data.me,
    [id, set] = useState(m.avatarId),
    [photo, change] = useState(m.photo || ""),
    [zoom, z] = useState(1),
    [x, X] = useState(50),
    [y, Y] = useState(50),
    file = useRef<HTMLInputElement>(null),
    [src, source] = useState("");
  useEffect(() => {
    if (!src) return;
    const pic = new Image();
    pic.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 360;
      const w = Math.min(pic.width, pic.height) / zoom;
      c.getContext("2d")!.drawImage(
        pic,
        ((pic.width - w) * x) / 100,
        ((pic.height - w) * y) / 100,
        w,
        w,
        0,
        0,
        360,
        360,
      );
      change(c.toDataURL("image/webp"));
    };
    pic.onerror = () => warn("사진을 읽을 수 없습니다");
    pic.src = src;
    return () => {
      pic.onload = null;
    };
  }, [src, x, y, zoom]);
  const select = (n) => {
    set(n);
    change("");
    source("");
  };
  return (
    <section className="profile">
      <h1>내 프로필</h1>
      <p>캐릭터를 고르거나 내 사진을 등록하세요.</p>
      <div className="profiles">
        <section className="panel">
          <Avatar id={id} photo={photo} size={168} />
          <h2>{m.displayName}</h2>
          <p>
            {m.scopeLabel}　/　{m.roleLabel}
          </p>
          <input
            hidden
            type="file"
            ref={file}
            accept="image/png,image/jpeg,image/webp"
            onChange={async (e) => {
              try {
                source(await imageFile(e.target.files![0]));
              } catch (e: any) {
                warn(e.message);
              }
            }}
          />
          {src && (
            <div>
              {[
                ["확대", zoom, z, 1, 3],
                ["가로", x, X, 0, 100],
                ["세로", y, Y, 0, 100],
              ].map(([label, v, fn, min, max]: any) => (
                <label key={label}>
                  {label}
                  <input
                    type="range"
                    min={min}
                    max={max}
                    value={v}
                    step="0.1"
                    onChange={(e) => fn(+e.target.value)}
                  />
                </label>
              ))}
            </div>
          )}
          <button className="soft" onClick={() => file.current?.click()}>
            내 사진 업로드
          </button>
          <button onClick={() => select(m.initial)}>기본 캐릭터로 복원</button>
          <button
            className="btn"
            onClick={async () => {
              if (await run("프로필", { avatar: id, photo }))
                location.assign(m.landing);
            }}
          >
            저장 후 대시보드로
          </button>
          {(photo !== (m.photo || "") || id !== m.avatarId) && (
            <button
              onClick={() => {
                select(m.avatarId);
                change(m.photo || "");
              }}
            >
              취소
            </button>
          )}
        </section>
        <section className="panel">
          <div className="between">
            <strong>캐릭터 선택</strong>
            <b>30종</b>
          </div>
          <div className="choices">
            {Array.from({ length: 30 }, (_, i) => (
              <button
                key={i}
                aria-pressed={!photo && id === i + 1}
                onClick={() => select(i + 1)}
              >
                <Avatar id={i + 1} size={77} />
              </button>
            ))}
          </div>
        </section>
      </div>
    </section>
  );
}
export async function readRows(file: File) {
  if (!file) throw Error("파일을 선택하세요");
  if (file.size > 3000000) throw Error("3MB 이하 파일을 선택하세요");
  if (/\.xlsx$/i.test(file.name)) {
    const Excel = await import("exceljs");
    const book = new Excel.Workbook();
    try {
      await book.xlsx.load(await file.arrayBuffer());
    } catch {
      throw Error("엑셀 파일을 열 수 없습니다. xlsx 형식으로 다시 저장하세요");
    }
    if (!book.worksheets[0]) throw Error("엑셀에 시트가 없습니다");
    const rows: any[] = [];
    book.worksheets[0].eachRow((row) => {
      const r: string[] = [];
      // 날짜 서식 칸은 영문 날짜 대신 연도-월-일로 읽는다
      row.eachCell((cell, i) => {
        const value = cell.result ?? cell.value;
        r[i - 1] =
          value instanceof Date
            ? value.toISOString().slice(0, 10)
            : cell.text;
      });
      rows.push(r);
    });
    return rows;
  }
  const csv = await import("papaparse");
  const result = csv.default.parse(decodeText(await file.arrayBuffer()), {
    skipEmptyLines: "greedy",
  });
  if (result.errors.length) throw Error("CSV 구분자와 따옴표를 확인하세요");
  return result.data as string[][];
}
export function Inbound({ data, run, warn }) {
  const [item, set] = useState(data.items[0]?.id),
    [extra, more] = useState<any[]>([]),
    [file, attach] = useState(""),
    [qty, setQty] = useState("1,000");
  const p = data.items.find((p) => p.id === item);
  if (!p) return <p>상품을 먼저 등록해 주세요.</p>;
  const submit = async (e, draft = false) => {
    if (extra.some((x) => !x.sku?.trim()))
      return warn("추가 품목의 옵션 코드를 입력하세요");
    if (
      new Set([p.sku, ...extra.map((x) => x.sku.trim())]).size !==
      extra.length + 1
    )
      return warn("같은 옵션은 수량을 합쳐 한 행에 입력하세요");
    const f = Object.fromEntries(new FormData(e)),
      rows = [
        { item, qty: qty.replaceAll(",", ""), file },
        ...extra.map((x) => ({
          item:
            data.items.find((i) => i.sku === x.sku.trim())?.id ||
            (draft ? item : undefined),
          pendingSku: data.items.some((i) => i.sku === x.sku.trim())
            ? undefined
            : x.sku,
          qty: String(x.qty).replaceAll(",", "").trim(),
        })),
      ].map((x) => ({ ...f, ...x }));
    if (rows.some((r) => !r.item || !Number.isInteger(+r.qty) || +r.qty < 1))
      return warn("상품 코드 또는 수량을 수정하세요");
    const r = await run(
      draft
        ? rows.length > 1
          ? "일괄 저장"
          : "임시 저장"
        : rows.length > 1
          ? "일괄 신청"
          : "입고 신청",
      rows.length === 1 ? rows[0] : { rows },
    );
    if (r) location.assign("/brand?menu=상세&id=" + r.id);
  };
  return (
    <form
      className="entry"
      onSubmit={(e) => {
        e.preventDefault();
        submit(e.currentTarget);
      }}
    >
      <h1>입고 신청</h1>
      <p>입고를 희망하는 상품과 수량을 확인해 주세요.</p>
      <section className="panel">
        <div className="pair">
          <label>
            브랜드
            <input readOnly value={data.me.scopeLabel} />
          </label>
          <label>
            입고 희망일
            <input type="date" name="date" defaultValue={data.day} required />
          </label>
          <label>
            상품
            <select value={item} onChange={(e) => set(e.target.value)}>
              {data.items.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            옵션 코드
            <input readOnly value={p.sku} />
          </label>
          <label>
            수량
            <input
              value={qty}
              onChange={(e) => setQty(e.target.value.replace(/개$/, ""))}
              inputMode="numeric"
              required
            />
          </label>
          <label>
            운송 방식
            <select name="transport">
              <option>차량 배송</option>
              <option>택배</option>
              <option>직접 전달</option>
            </select>
          </label>
        </div>
        <details>
          <summary>
            입고 확정 시 등록된 담당자에게 알림이 표시됩니다.　＋ 상세 입력
          </summary>
          <h3>추가 품목과 첨부</h3>
          <a href="/inbound-template.csv" download>
            입고 양식 다운로드
          </a>
          <label>
            CSV · 엑셀 (첫 행은 옵션 코드, 수량)
            <input
              type="file"
              accept=".csv,.xlsx"
              onChange={async (e) => {
                try {
                  const r = await readRows(e.target.files![0]);
                  more(
                    r.slice(1).map(([sku = "", qty = ""]) => ({
                      sku: sku.trim(),
                      qty,
                    })),
                  );
                } catch (e) {
                  warn(e instanceof Error ? e.message : "양식을 확인하세요");
                }
              }}
            />
          </label>
          {extra.map((row, i) => (
            <div className="actions" key={i}>
              {["sku", "qty"].map((k) => (
                <input
                  key={k}
                  aria-label={
                    "추가 품목 " +
                    (i + 1) +
                    (k === "sku" ? " 옵션 코드" : " 수량")
                  }
                  value={row[k]}
                  onChange={(e) =>
                    more(
                      extra.map((r, j) =>
                        i === j ? { ...r, [k]: e.target.value } : r,
                      ),
                    )
                  }
                />
              ))}
              {!data.items.some((p) => p.sku === row.sku) && "미등록"}
              <button
                type="button"
                onClick={() => more(extra.filter((_, j) => j !== i))}
              >
                삭제
              </button>
            </div>
          ))}
          <button
            type="button"
            className="soft"
            onClick={() => more([...extra, { sku: "", qty: 1 }])}
          >
            품목 추가
          </button>
          <div className="pair">
            <label>
              입고 센터
              <select name="center">
                {data.centers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              LOT
              <input name="lot" />
            </label>
            <label>
              소비기한
              <input name="expiry" type="date" />
            </label>
            <label>
              연락 담당자
              <input name="phone" />
            </label>
            <label>
              포장 요청
              <input name="note" />
            </label>
          </div>
          <label>
            거래명세서 이미지
            <input
              type="file"
              accept="image/*"
              onChange={async (e) => {
                try {
                  attach(await imageFile(e.target.files![0]));
                } catch (e: any) {
                  // 잘못된 파일로 바꾸면 이전 첨부가 남지 않게 비운다
                  attach("");
                  warn(e.message);
                }
              }}
            />
          </label>
          <button
            className="soft"
            type="button"
            disabled={
              !data.create.includes("임시 저장") || extra.some((x) => !x.sku)
            }
            onClick={(e) => submit(e.currentTarget.form, true)}
          >
            임시 저장
          </button>
        </details>
      </section>
      <div className="between">
        <a href="/brand" className="back">
          돌아가기
        </a>
        <button className="btn">입고 신청 제출</button>
      </div>
    </form>
  );
}
