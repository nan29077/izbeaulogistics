"use client";
import React, { useState, useEffect, useRef } from "react";
import avatars from "../public/brand/avatars/index.json";
import Work from "./Work";
import Dashboard from "./Dashboard";
import { Register, Invite, Inbound, Profile } from "./Forms";
import { DialogHost } from "./Dialog";
import { NavIcon } from "./NavIcon";
import { fields } from "../lib/permissions.mjs";
import { Home, Logo } from "./PublicSite";
export function Avatar({ id, photo = "", size = 61 }) {
  const a = avatars[id - 1];
  return (
    <span className="avatar" style={{ width: size, height: size }}>
      <img
        alt={photo ? "내 사진" : a.alt}
        src={photo || a.src}
        style={
          photo
            ? {}
            : {
                width: (100 * a.sourceRect[2]) / a.visibleSize + "%",
                height: (100 * a.sourceRect[3]) / a.visibleSize + "%",
              }
        }
      />
    </span>
  );
}
function Password({
  name = "password",
  label = "비밀번호",
  placeholder = "비밀번호를 입력하세요",
  toggle = true,
  iosChrome = false,
}) {
  const [show, set] = useState(false);
  return (
    <label>
      {label}
      <span className="inside">
        <input
          suppressHydrationWarning={iosChrome}
          name={name}
          type={show ? "text" : "password"}
          placeholder={placeholder}
          required
          autoComplete={
            label === "비밀번호" ? "current-password" : "new-password"
          }
        />
        {toggle && (
          <button type="button" onClick={() => set(!show)}>
            {show ? "숨기기" : "보기"}
          </button>
        )}
      </span>
    </label>
  );
}
function Login({ demo, run, iosChrome }) {
  const email = useRef<HTMLInputElement>(null);
  // 화면 스크립트가 연결되기 전 누른 버튼은 아무 동작도 하지 않으므로 준비 후 활성화한다
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <main className="login">
      <div className="scene" />
      <section>
        <Logo />
        <h1>로그인</h1>
        <p>최고관리자가 등록한 계정으로 로그인하세요.</p>
        {/* 아이폰 크롬 자동 완성이 로그인 폼과 입력 칸에 식별자를 추가한다. */}
        <form
          suppressHydrationWarning={iosChrome}
          onSubmit={(e) => {
            e.preventDefault();
            run("로그인", values(e));
          }}
        >
          <label>
            이메일
            <input
              suppressHydrationWarning={iosChrome}
              ref={email}
              type="email"
              name="email"
              placeholder="name@company.co.kr"
              required
            />
          </label>
          <Password iosChrome={iosChrome} />
          <div className="between links">
            <a href="/">메인으로</a>
            <button
              type="button"
              onClick={async () => {
                if (!email.current?.reportValidity()) return;
                const r = await run("재설정", { email: email.current?.value });
                if (r?.raw) location.assign("/activate#" + r.raw);
              }}
            >
              비밀번호 재설정
            </button>
          </div>
          <button className="btn" disabled={!ready}>
            로그인
          </button>
        </form>
        {!!demo.length && (
          <div className="demo">
            <div className="between">
              <strong>테스트 로그인</strong>
              <b>시연 전용</b>
            </div>
            <div>
              {demo.map((x) => (
                <button
                  className="soft"
                  key={x.id}
                  type="button"
                  disabled={!ready}
                  onClick={() => run("시연", { id: x.id })}
                >
                  {x.button}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
function Activate({ run }) {
  const [info, set] = useState<any>({}),
    [mail, send] = useState("");
  useEffect(() => {
    run("초대 확인", { raw: location.hash.slice(1) }).then((r) => r && set(r));
  }, []);
  return (
    <main className="activation">
      <Logo />
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          run("활성화", { ...values(e), raw: location.hash.slice(1) });
        }}
      >
        <h1>{info.reset ? "비밀번호 재설정" : "최초 접속"}</h1>
        <p>등록된 이메일 인증을 마친 뒤 비밀번호를 설정하세요.</p>
        <label>
          업무용 이메일
          <span className="inside">
            <input readOnly value={info.email || ""} />
            <button
              type="button"
              onClick={async () => {
                const r = await run("인증 요청", {
                  raw: location.hash.slice(1),
                });
                if (r) send(r.mail);
              }}
            >
              인증 요청
            </button>
          </span>
        </label>
        {mail && <p className="notice">시연 메일함 · {mail} (5분 이내)</p>}
        <label>
          이메일 확인 코드
          <input
            required
            name="code"
            inputMode="numeric"
            placeholder="받은 코드를 입력하세요."
          />
        </label>
        <Password
          label="새 비밀번호"
          placeholder="본인이 사용할 비밀번호를 입력하세요. (10자 이상)"
        />
        <Password
          label="새 비밀번호 확인"
          name="repeat"
          placeholder="비밀번호를 한 번 더 입력하세요."
          toggle={false}
        />
        <button className="btn">설정 후 로그인 화면으로</button>
      </form>
    </main>
  );
}
export const values = (e) => Object.fromEntries(new FormData(e.currentTarget));
export async function api(action, values = {}, request = crypto.randomUUID()) {
  const res = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, values, request }),
    cache: "no-store",
  });
  const data = await res.json().catch(() => {
    throw new TypeError("서버 응답을 확인할 수 없습니다");
  });
  if (!res.ok) {
    if (action === "조회" && res.status >= 500) throw new TypeError(data.error);
    throw Error(data.error);
  }
  return data;
}
export default function Client({ path, landing, demo, iosChrome }) {
  const [data, setData] = useState<any>(),
    [error, warn] = useState(""),
    [busy, setBusy] = useState(false),
    [loadError, setLoadError] = useState(false),
    [drawer, toggle] = useState(false),
    [view, setView] = useState(["", ""]);
  const lock = useRef(false),
    latest = useRef(0),
    viewer = useRef(""),
    menuButton = useRef<HTMLButtonElement>(null),
    uncertain = useRef<any>(null);
  const open = (page = "", id = "") => {
    toggle(false);
    if (path !== landing) {
      location.assign(
        landing +
          "?menu=" +
          encodeURIComponent(page) +
          "&id=" +
          encodeURIComponent(id),
      );
      return;
    }
    setView([page, id]);
    window.history.pushState(
      null,
      "",
      landing +
        (page
          ? "?menu=" +
            encodeURIComponent(page) +
            "&id=" +
            encodeURIComponent(id)
          : ""),
    );
  };
  const privatePage = !["/", "/login", "/activate"].includes(path);
  async function load() {
    const seq = ++latest.current;
    const r = await api("조회").catch((error) => {
      if (seq === latest.current) throw error;
    });
    if (seq !== latest.current) return;
    const scope = JSON.stringify([
      r.me.id,
      r.me.index,
      r.me.brand,
      r.me.template,
    ]);
    if (
      r.me.landing !== landing ||
      (viewer.current && viewer.current !== scope)
    ) {
      setData(null);
      location.replace(r.me.landing);
      return;
    }
    viewer.current = scope;
    setLoadError(false);
    setData(r);
  }
  function refresh() {
    load().catch((e) => {
      if (e instanceof TypeError) setLoadError(true);
      else location.replace("/login");
    });
  }
  async function run(action, v = {}, key = crypto.randomUUID()) {
    if (lock.current) return;
    const business =
      Object.hasOwn(fields, action) ||
      ["일괄 주문", "일괄 보류", "일괄 신청", "일괄 저장"].includes(action);
    if (uncertain.current && business && uncertain.current.key !== key) {
      warn("이전 업무의 처리 결과를 먼저 대조하세요.");
      return;
    }
    lock.current = true;
    setBusy(true);
    warn("");
    try {
      const r = await api(action, v, key);
      if (r.go) {
        if (typeof BroadcastChannel !== "undefined") {
          const ch = new BroadcastChannel("iz-login");
          ch.postMessage("변경");
          ch.close();
        }
        location.replace(r.go);
        return r;
      }
      if (uncertain.current?.key === key && !r.pending)
        uncertain.current = null;
      if (
        privatePage &&
        ![
          "파일",
          "감사",
          "내보내기",
          "원문",
          "추천",
          "보고서",
          "피킹 동선",
          "라벨",
        ].includes(action)
      )
        await load().catch(() => setLoadError(true));
      if (r.message) warn(r.message);
      return r;
    } catch (e: any) {
      if (e instanceof TypeError) {
        if (business) uncertain.current = { key, action, v };
        warn(
          uncertain.current
            ? "통신 미확정 · 재접속 후 결과를 대조하세요"
            : "연결 상태를 확인하고 다시 시도하세요.",
        );
      } else {
        if (business && uncertain.current?.key === key)
          uncertain.current = null;
        warn(e.message);
      }
      return null;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    const sync = () => {
      const q = new URLSearchParams(location.search);
      setView([q.get("menu") || "", q.get("id") || ""]);
    };
    sync();
    const ch =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel("iz-login");
    if (ch)
      ch.onmessage = () => {
        if (privatePage) {
          setData(null);
          location.replace("/login");
        } else if (path === "/") location.reload();
      };
    const onShow = (e) => {
      if (e.persisted) location.reload();
    };
    const desktop = window.matchMedia("(min-width: 931px)");
    const collapse = () => {
      if (desktop.matches) toggle(false);
    };
    const check = () => {
      if (
        privatePage &&
        !lock.current &&
        document.visibilityState === "visible"
      )
        refresh();
    };
    if (privatePage) refresh();
    const timer = window.setInterval(check, 45000);
    window.addEventListener("popstate", sync);
    window.addEventListener("pageshow", onShow);
    desktop.addEventListener("change", collapse);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      latest.current++;
      clearInterval(timer);
      ch?.close();
      window.removeEventListener("popstate", sync);
      window.removeEventListener("pageshow", onShow);
      desktop.removeEventListener("change", collapse);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  useEffect(() => {
    if (!drawer) return;
    const trigger = menuButton.current;
    (
      document.querySelector<HTMLElement>("aside nav .active") ||
      document.querySelector<HTMLElement>("aside nav button")
    )?.focus();
    const escape = (e) => {
      if (e.key === "Escape") toggle(false);
    };
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("keydown", escape);
      trigger?.focus();
    };
  }, [drawer]);
  const [page, id] = view,
    me = data?.me;
  useEffect(() => {
    document.querySelector(".desk")?.scrollTo(0, 0);
  }, [page, id]);
  const selected = path.startsWith("/admin/accounts")
    ? 1
    : path === "/brand/inbound/new"
      ? 2
      : path === "/settings/profile"
        ? -1
        : page
          ? me && me.menu.includes(page)
            ? me.menu.indexOf(page)
            : -2 // 상세·탭처럼 메뉴에 없는 화면은 아무 메뉴도 선택하지 않는다
          : 0;
  const props = { data, open, run, warn, path, id, page };
  return (
    <>
      {path === "/" ? (
        <Home landing={landing} />
      ) : path === "/login" ? (
        <Login demo={demo} run={run} iosChrome={iosChrome} />
      ) : path === "/activate" ? (
        <Activate run={run} />
      ) : !me && loadError ? (
        <main className="loading">
          <section className="panel" role="alert">
            <h2>업무 공간을 불러오지 못했습니다.</h2>
            <p>연결 상태를 확인한 후 다시 시도하세요.</p>
            <button className="btn" onClick={refresh}>
              다시 시도
            </button>
          </section>
        </main>
      ) : !me ? (
        <div
          className="loading"
          role="status"
          aria-label="업무 공간을 불러오는 중"
        >
          <span>
            <img
              src="/brand/identity/favicon.svg"
              alt=""
              width={52}
              height={52}
            />
          </span>
        </div>
      ) : (
        <div className={"shell " + (drawer ? "expanded" : "")}>
          {drawer && (
            <button
              className="shade"
              onClick={() => toggle(false)}
              aria-label="메뉴 닫기"
            />
          )}
          <aside id="workMenu">
            <Logo />
            <nav>
              {me.menu.map((name, i) => (
                <button
                  key={name}
                  className={selected === i ? "active" : ""}
                  aria-current={selected === i ? "page" : undefined}
                  onClick={() => open(i ? name : "")}
                >
                  <NavIcon name={name} />
                  <span>{name}</span>
                </button>
              ))}
            </nav>
            <a
              className={selected === -1 ? "active settings" : "settings"}
              href="/settings/profile"
            >
              <NavIcon name="내 설정" />
              <span>내 설정</span>
            </a>
            <footer>
              <a href="/">
                <NavIcon name="메인" />
                메인으로
              </a>
              <button onClick={() => run("로그아웃")}>
                <NavIcon name="로그아웃" />
                로그아웃
              </button>
            </footer>
          </aside>
          <header inert={drawer}>
            <button
              className="burger"
              ref={menuButton}
              aria-controls="workMenu"
              aria-expanded={drawer}
              onClick={() => toggle(!drawer)}
              aria-label="메뉴 열기"
            >
              ☰
            </button>
            <strong>{me.scopeLabel}</strong>
            <span> /　업무 공간</span>
            {me.spaces.length > 1 && (
              <select
                aria-label="업무 공간 전환"
                value={me.index}
                onChange={(e) => run("전환", { index: e.target.value })}
              >
                {me.spaces.map((x, i) => (
                  <option key={i} value={i}>
                    {x}
                  </option>
                ))}
              </select>
            )}
            <a href="/settings/profile">
              <Avatar id={me.avatarId} photo={me.photo} />
              <strong>{me.displayName}</strong>
              <b>{me.roleLabel}</b>
            </a>
          </header>
          <main className="desk" inert={drawer}>
            {loadError && (
              <p className="notice" role="alert">
                최신 내역을 불러오지 못했습니다.{" "}
                <button onClick={refresh}>다시 조회</button>
              </p>
            )}
            {path.endsWith("/invite") ? (
              <Invite {...props} />
            ) : path === "/admin/accounts/new" ? (
              <Register {...props} />
            ) : path === "/settings/profile" ? (
              <Profile {...props} />
            ) : path === "/brand/inbound/new" ? (
              <Inbound {...props} />
            ) : page ? (
              <Work key={page + id} {...props} />
            ) : (
              <Dashboard data={data} open={open} />
            )}
          </main>
        </div>
      )}
      <DialogHost />
      {busy && (
        <div className="busy" role="status">
          처리 중…
        </div>
      )}
      {(error || uncertain.current) && !busy && (
        <div role="alert" className="toast">
          {error || "이전 업무의 처리 결과를 대조하세요."}{" "}
          {uncertain.current && (
            <button
              onClick={async () => {
                const x = uncertain.current;
                const r = await run("대조", {}, x.key);
                const result = r?.pending ? await run(x.action, x.v, x.key) : r;
                if (result?.id) {
                  if (path === "/brand/inbound/new") open("상세", result.id);
                  else location.reload();
                }
              }}
            >
              대조 및 재시도
            </button>
          )}
          {!uncertain.current && (
            <button aria-label="닫기" onClick={() => warn("")}>
              닫기
            </button>
          )}
        </div>
      )}
    </>
  );
}
