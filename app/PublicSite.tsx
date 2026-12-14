import PublicMenu from "./PublicMenu";

export const navigation = [
  { path: "/service", label: "서비스 소개" },
  { path: "/guide", label: "이용 방법" },
  { path: "/brand-work", label: "브랜드 업무" },
] as const;

export const jobs = [
  { id: "inbound", name: "입고 신청" },
  { id: "stock", name: "재고 확인" },
  { id: "shipping", name: "출고 추적" },
  { id: "support", name: "CS 확인" },
] as const;

function JobIcon({ id }: { id: (typeof jobs)[number]["id"] }) {
  const icons = {
    inbound: (
      <>
        <path fill="white" d="M4 15h24v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z" />
        <path fill="var(--fill)" d="m4 15 4-6h2m12 0h2l4 6" />
        <path fill="var(--fill)" d="M13 15h6v6h-6z" />
        <path d="M16 2.8v8.4m-3.7-3.8 3.7 3.8 3.7-3.8M8 24.3h3.2" />
      </>
    ),
    stock: (
      <>
        <path fill="white" d="M6 14V6h9v8m3 0V6h8v8M6 26v-8h8v8" />
        <path fill="var(--fill)" d="M6 14V6h9v8zM17 26v-8h9v8z" />
        <path d="M3 4v24m26-24v24M3 14h26M3 26h26M10.5 6v2.4M22 6v2.4M10 18v2.4M21.5 18v2.4" />
      </>
    ),
    shipping: (
      <>
        <path fill="white" d="M3 10V7a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v16H3v-3" />
        <path fill="var(--fill)" d="M19 11h5.5l4.5 6v6H19z" />
        <path d="M23 11v6h6M2 13h9m-7 4h4" />
        <circle cx="9" cy="23.5" r="3.1" fill="white" />
        <circle cx="24" cy="23.5" r="3.1" fill="white" />
      </>
    ),
    support: (
      <>
        <path
          fill="var(--fill)"
          d="M15 13h10a4 4 0 0 1 4 4v12l-5-3h-9a4 4 0 0 1-4-4v-5a4 4 0 0 1 4-4Z"
        />
        <path
          fill="white"
          d="M8 4h11a5 5 0 0 1 5 5v7a5 5 0 0 1-5 5H9l-6 4V9a5 5 0 0 1 5-5Z"
        />
        <path d="m9 12 3 3 6-6" />
      </>
    ),
  };
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {icons[id]}
    </svg>
  );
}

export function Logo() {
  return (
    <a href="/" className="logo">
      <img src="/brand/identity/logo.svg" alt="이즈뷰 물류다" />
    </a>
  );
}

export function PublicHeader({ landing, path = "/" }) {
  const menu = (
    <nav aria-label="서비스 안내">
      {navigation.map((item) => (
        <a
          key={item.path}
          href={item.path}
          aria-current={path === item.path ? "page" : undefined}
        >
          {item.label}
        </a>
      ))}
    </nav>
  );
  return (
    <header className="publicHeader">
      <PublicMenu>{menu}</PublicMenu>
      <Logo />
      {menu}
      <a href={landing || "/login"} className="btn">
        {landing ? "대시보드" : "로그인"}
      </a>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="publicFoot">
      <div className="business">
        <strong>주식회사 이즈뷰</strong>
        <span>대표 김나현</span>
        <span>사업자등록번호 811-88-03180</span>
        <span className="contact">
          서울특별시 마포구 동교로27길 12, 3층 303호
        </span>
        <a className="contact" href="mailto:biz@izbeau.com">
          biz@izbeau.com
        </a>
      </div>
      <nav aria-label="사업자 및 정책 안내">
        <a href="https://izbeau.com/company" target="_blank" rel="noreferrer">
          사업자정보
        </a>
        <a href="https://izbeau.com/terms" target="_blank" rel="noreferrer">
          이용약관
        </a>
        <a href="https://izbeau.com/privacy" target="_blank" rel="noreferrer">
          개인정보처리방침
        </a>
      </nav>
    </footer>
  );
}

export function Home({ landing }) {
  return (
    <div className="publicSite home">
      <PublicHeader landing={landing} />
      <main id="intro">
        <h1>
          입고부터 CS까지,
          <br />
          브랜드 물류를 <em>한눈에</em>
        </h1>
      </main>
      <section id="jobs" aria-label="브랜드 업무 바로가기">
        {jobs.map((job) => (
          <a href={"/brand-work#" + job.id} key={job.id}>
            <JobIcon id={job.id} />
            {job.name}
          </a>
        ))}
      </section>
      <PublicFooter />
    </div>
  );
}
