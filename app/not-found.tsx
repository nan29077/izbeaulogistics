import { Logo } from "./PublicSite";
export default function NotFound() {
  return (
    <main className="missing">
      <section className="panel">
        <Logo />
        <h1>페이지를 찾을 수 없습니다</h1>
        <p>주소가 바뀌었거나 없는 페이지입니다.</p>
        <a className="btn" href="/">
          메인으로
        </a>
      </section>
    </main>
  );
}
