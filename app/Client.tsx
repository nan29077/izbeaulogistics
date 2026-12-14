"use client";
import React, { useState, useEffect, useRef } from "react";
import avatars from "../public/brand/avatars/index.json";
import Work from "./Work";
import { Register, Invite, Inbound, Profile } from "./Forms";
import { DialogHost } from "./Dialog";
export function Logo() {
  return (
    <a href="/" className="logo">
      <img src="/brand/identity/logo.svg" alt="이즈뷰 물류다" />
    </a>
  );
}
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
function Home({ landing }) {
  const label = landing ? "대시보드로" : "로그인",
    link = landing || "/login";
  return (
    <main className="home">
      <header>
        <Logo />
        <nav>
          <a href="#intro">서비스 소개</a>
          <a href="#how">이용 방법</a>
          <a href="#jobs">브랜드 업무</a>
          <a href={link} className="btn">
            {label}
          </a>
        </nav>
      </header>
      <section id="intro">
        <b>브랜드를 위한 통합 물류관리</b>
        <h1>
          입고부터 CS까지,
          <br />
          브랜드 물류를 한눈에
        </h1>
        <p>
          입고를 신청하고 재고와 배송 현황을 살펴보세요.
          <br />
          고객 문의가 어떻게 처리됐는지도 바로 알 수 있어요.
        </p>
        <a href={link} className="btn">
          {landing ? label : "로그인하기"}　&gt;
        </a>
      </section>
      <section id="jobs">
        {["입고 신청", "재고 확인", "출고 추적", "CS 확인"].map((x, i) => (
          <div key={x}>
            <strong>
              <span>0{i + 1}</span>
              {x}
            </strong>
            {
              [
                "상품과 입고 희망일을 등록합니다.",
                "주문 가능한 수량을 확인합니다.",
                "상자별 배송 내역을 조회합니다.",
                "문의 처리 과정과 결과를 봅니다.",
              ][i]
            }
          </div>
        ))}
      </section>
      <section id="how">
        <div>
          <b>이용 방법</b>최고관리자에게 계정을 받은 뒤 비밀번호를 설정하고
          로그인하세요.
        </div>
        <a href={link} className="btn">
          {label}
        </a>
      </section>
    </main>
  );
}
function Password({
  name = "password",
  label = "비밀번호",
  placeholder = "비밀번호를 입력하세요",
  toggle = true,
}) {
  const [show, set] = useState(false);
  return (
    <label>
      {label}
      <span className="inside">
        <input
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
function Login({ demo, run }) {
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
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run("로그인", values(e));
          }}
        >
          <label>
            이메일
            <input
              ref={email}
              type="email"
              name="email"
              placeholder="name@company.co.kr"
              required
            />
          </label>
          <Password />
          <div className="between links">
            <a href="/">메인으로</a>
            <button
              type="button"
              onClick={async () => {
                const r = await run("재설정", { email: email.current?.value });
                if (r?.raw) location.assign("/activate#" + r.raw);
              }}
            >
              비밀번호 재설정
            </button>
          </div>
          <button className="btn">로그인</button>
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
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}
const captions = [
  ["물류센터와 브랜드 계정의 현황입니다.", "확인할 업무"],
  ["1센터의 오늘 입고와 인계 현황입니다.", "오늘의 작업"],
  ["바구니와 작업 위치를 확인하고 상품을 스캔하세요.", "다음 작업"],
  ["처리 기한이 가까운 문의부터 확인하세요.", "담당 상담 목록"],
  ["위탁 보충과 자사 매입을 구분해 확인하세요.", "발주 요청과 입고 차이"],
  ["이번 달 계약별 작업비 확인 현황입니다.", "작업 비용 예시"],
  ...["확인이 필요한 업무", "확인이 필요한 업무", "최근 처리 내역"].map((x) => [
    "",
    x,
  ]),
];
function Dashboard({ data, open }) {
  const { me, items, kpis, rows, clock } = data;
  const [sub, heading] = captions[me.screen - 3],
    p = items[0];
  const date = new Date(new Date(clock).getTime() + 32400000),
    time = date.toISOString().slice(11, 16);
  return (
    <>
      <div className="between dashHeading">
        <div>
          <h1>{me.menu[0]}</h1>
          <p>
            {me.partner
              ? p
                ? p.name + "   /   " + p.sku + "   ·   입출고 현황"
                : "등록된 상품이 없습니다"
              : sub}
          </p>
        </div>
        {me.admin ? (
          <a className="btn" href="/admin/accounts/new">
            +　계정 등록
          </a>
        ) : me.partner && !me.viewer && me.rights.includes("등록") ? (
          <a className="btn" href="/brand/inbound/new">
            +　입고 신청
          </a>
        ) : (
          <small>
            {date.getUTCMonth() + 1}월 {date.getUTCDate()}일　{time} 기준
          </small>
        )}
      </div>
      <section className="kpis">
        {kpis.map((k, i) => (
          <button key={k.label} onClick={() => open("지표", String(i))}>
            {k.label}
            <strong>{k.value}</strong>
          </button>
        ))}
      </section>
      <div className="between rowHeading">
        <h2>{heading}</h2>
        <small>{me.viewer ? "조회 전용" : "최근 업데이트　" + time}</small>
      </div>
      <section className="panel rows">
        {rows.map(([label, title, status, due, id], i) => (
          <button
            key={i}
            onClick={() =>
              open(
                "상세",
                id ||
                  {
                    "계정 요청": "계정·권한",
                    "작업 비용": "정산",
                    "파손 확인": "IN-A1",
                    "상품 판정": "IN-A1",
                    "입고 현황": "IN-A1",
                    "입고 차이": "IN-A1",
                    "고객 문의": me.brand === "B" ? "O-092" : "CS-081",
                    "상품 누락": "CS-081",
                    "포장 검수": "O-082",
                    물류비: "B-100",
                    "추가 작업": "B-100",
                    합계: "B-100",
                  }[label] ||
                  label,
              )
            }
          >
            <strong>{label}</strong>
            <span>{title}</span>
            <b>{status}</b>
            <span>{due}</span>
          </button>
        ))}
        {!rows.length && <p>처리할 업무가 없습니다.</p>}
      </section>
    </>
  );
}
export default function Client({ path, landing, demo }) {
  const [data, setData] = useState<any>(),
    [error, warn] = useState(""),
    [busy, setBusy] = useState(false),
    [drawer, toggle] = useState(false),
    [view, setView] = useState(["", ""]);
  const lock = useRef(false),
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
    window.scrollTo(0, 0);
  };
  const privatePage = !["/", "/login", "/activate"].includes(path);
  async function load() {
    const r = await api("조회");
    if (r.me.landing !== landing || (data && data.me.id !== r.me.id)) {
      location.replace(r.me.landing);
      return;
    }
    setData(r);
  }
  async function run(action, v = {}, key = crypto.randomUUID()) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    warn("");
    try {
      const r = await api(action, v, key);
      if (r.go) {
        const ch = new BroadcastChannel("iz-login");
        ch.postMessage("변경");
        ch.close();
        location.replace(r.go);
        return r;
      }
      if (privatePage && !["파일", "감사", "내보내기", "원문"].includes(action))
        await load();
      if (r.message) warn(r.message);
      return r;
    } catch (e: any) {
      if (e instanceof TypeError) {
        uncertain.current = { key, action, v };
        warn("통신 미확정 · 재접속 후 결과를 대조하세요");
      } else warn(e.message);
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
    const ch = new BroadcastChannel("iz-login");
    ch.onmessage = () => {
      if (privatePage) {
        setData(null);
        location.replace("/login");
      } else if (path === "/") location.reload();
    };
    const onShow = (e) => {
      if (e.persisted) location.reload();
    };
    const esc = (e) => {
      if (e.key === "Escape") toggle(false);
    };
    const check = () => {
      if (privatePage && document.visibilityState === "visible")
        load().catch(() => {
          setData(null);
          location.replace("/login");
        });
    };
    if (privatePage) load().catch((e) => warn(e.message));
    const timer = window.setInterval(() => {
      if (
        privatePage &&
        document.visibilityState === "visible" &&
        !lock.current
      )
        load().catch((e) => {
          if (!(e instanceof TypeError)) {
            setData(null);
            location.replace("/login");
          }
        });
    }, 45000);
    window.addEventListener("popstate", sync);
    window.addEventListener("pageshow", onShow);
    window.addEventListener("keydown", esc);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      ch.close();
      window.removeEventListener("popstate", sync);
      window.removeEventListener("pageshow", onShow);
      window.removeEventListener("keydown", esc);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  const [page, id] = view,
    me = data?.me;
  const selected = path.startsWith("/admin/accounts")
    ? 1
    : path === "/brand/inbound/new"
      ? 2
      : path === "/settings/profile"
        ? -1
        : page
          ? me?.menu.indexOf(page)
          : 0;
  const props = { data, open, run, warn, path, id, page };
  return (
    <>
      {path === "/" ? (
        <Home landing={landing} />
      ) : path === "/login" ? (
        <Login demo={demo} run={run} />
      ) : path === "/activate" ? (
        <Activate run={run} />
      ) : !me ? (
        <div className="loading" role="status" aria-label="업무 공간을 불러오는 중">
          <span>
            <img src="/brand/identity/favicon.svg" alt="" width={52} height={52} />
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
          <aside>
            <Logo />
            <nav>
              {me.menu.map((name, i) => (
                <button
                  key={name}
                  className={selected === i ? "active" : ""}
                  onClick={() => open(i ? name : "")}
                >
                  {name}
                </button>
              ))}
            </nav>
            <a
              className={selected === -1 ? "active settings" : "settings"}
              href="/settings/profile"
            >
              내 설정
            </a>
            <footer>
              <a href="/">메인으로</a>
              <button onClick={() => run("로그아웃")}>로그아웃</button>
            </footer>
          </aside>
          <header>
            <button
              className="burger"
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
          <main className="desk">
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
      {error && (
        <div role="alert" className="toast">
          {error}{" "}
          {uncertain.current && (
            <button
              onClick={async () => {
                const x = uncertain.current;
                const r = await run("대조", {}, x.key);
                if (r?.pending) await run(x.action, x.v, x.key);
                uncertain.current = null;
              }}
            >
              대조 및 재시도
            </button>
          )}
          <button aria-label="닫기" onClick={() => warn("")}>
            닫기
          </button>
        </div>
      )}
    </>
  );
}
