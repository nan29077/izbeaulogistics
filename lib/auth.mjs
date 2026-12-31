import {
  randomBytes,
  randomInt,
  scryptSync,
  createHash,
  timingSafeEqual,
} from "node:crypto";
import { templates } from "./seed.mjs";
import { check, day, qty, required, uid, now, closed, agentFor } from "./core.mjs";
import { local } from "./db.mjs";
import { centerIds } from "./sites.mjs";
export const hash = (x) => createHash("sha256").update(String(x)).digest("hex");
export const token = () => randomBytes(32).toString("base64url");
function password(p, salt = token()) {
  check(
    typeof p === "string" && p.length >= 10 && p.length <= 128,
    "비밀번호는 10~128자로 설정하세요",
  );
  return salt + ":" + scryptSync(p, salt, 64).toString("hex");
}
function verify(u, p) {
  if (typeof p !== "string" || p.length < 10 || p.length > 128) return false;
  if (!u?.password) {
    timingSafeEqual(Buffer.from(password(p, "decoy")), Buffer.from(decoy));
    return false;
  }
  return timingSafeEqual(
    Buffer.from(password(p, u.password.split(":")[0])),
    Buffer.from(u.password),
  );
}
const valid = (u) => u && !u.disabled && (!u.until || u.until >= day());
export function identity(s, key) {
  const session = s.sessions.find(
    (v) => v.key === hash(key) && v.until > Date.now(),
  );
  const u = s.users.find((x) => x.id === session?.id);
  if (!valid(u) || !u.active) return null;
  const grant = u.grants[session.index],
    t = templates().find((r) => r.id === grant.template);
  const company = s.brands.find((b) => b.id === grant.brand);
  if (grant.brand !== "*" && (!company || (company.end && company.end < day())))
    return null;
  return {
    ...t,
    ...grant,
    id: u.id,
    displayName: u.name,
    avatarId: u.avatar,
    initial: u.initial,
    photo: u.photo,
    scopeLabel: t.landing === "/brand" ? company.name : t.scopeLabel,
    index: session.index,
    spaces: u.grants.map(
      (g) =>
        (s.brands.find((b) => b.id === g.brand)?.name || "전체") +
        " / " +
        templates().find((r) => r.id === g.template).roleLabel,
    ),
    // 계약 허용 업무와 보관 센터는 계정 권한과 교집합으로 적용한다
    contract: grant.brand === "*" ? undefined : company.actions,
    centers:
      grant.brand === "*"
        ? grant.warehouse === "*" || !grant.warehouse
          ? centerIds(s)
          : [grant.warehouse]
        : company.centers || ["1센터"],
    viewer: t.role === "BRAND_VIEWER",
    partner: t.landing === "/brand",
    admin: t.role === "SUPER_ADMIN",
  };
}
function invalidate(s, id) {
  s.sessions = s.sessions.filter((x) => x.id !== id);
  s.challenges = s.challenges.filter((x) => x.id !== id);
}
const masked = (email) => email.replace(/^(.).*@/, "$1***@");
function challenge(s, u, reset = false) {
  check(valid(u));
  s.challenges = s.challenges.filter((x) => x.id !== u.id);
  const raw = token(),
    end = Date.now() + s.inviteHours * 3600000;
  s.challenges.push({
    key: hash(raw),
    id: u.id,
    end,
    reset,
    tries: 0,
    sends: 0,
  });
  return { raw, end, id: u.id };
}
function start(s, u, key, index = 0) {
  check(valid(u) && u.active && u.grants[index], "사용할 수 없는 계정입니다");
  const raw = token();
  s.sessions = s.sessions.filter(
    (x) => x.key !== hash(key) && x.until > Date.now(),
  );
  s.sessions.push({
    key: hash(raw),
    id: u.id,
    index,
    until: Date.now() + 28800000,
  });
  const i = identity(s, raw);
  check(i);
  return { cookie: raw, go: i.landing };
}
// 바뀐 권한으로 더 이상 처리할 수 없는 미결 업무를 관리자에게 넘긴다
export function reassign(s, user, to, label) {
  // 상담 담당은 같은 화주를 맡은 다른 CS에게 먼저 넘긴다
  for (const d of s.docs) {
    if (
      d.agent !== user.id ||
      closed(d) ||
      user.grants.some(
        (g) => g.template === "cs" && (g.brand === "*" || g.brand === d.brand),
      )
    )
      continue;
    d.agent = agentFor(s, d.brand) || to;
    d.history.push({ action: label, by: to, at: now(), note: user.id });
  }
  for (const d of s.docs) {
    if (d.worker !== user.id || closed(d)) continue;
    const center = d.dest || d.center || "1센터";
    const ok = user.grants.some(
      (g) =>
        g.template === "warehouse" &&
        (g.brand === "*" || g.brand === d.brand) &&
        (!g.warehouse || g.warehouse === "*" || g.warehouse === center),
    );
    if (ok) continue;
    d.worker = to;
    d.history.push({ action: label, by: to, at: now(), note: user.id });
  }
}
export const adminActions = [
  "계정 등록",
  "재발급",
  "회수",
  "공유 기록",
  "정지",
  "해제",
  "권한 변경",
  "초대 기한",
];
// 사용 기한·계약 종료일은 비우거나 날짜 형식만 받는다
export const dateOrEmpty = (x) => {
  check(
    x === undefined ||
      x === null ||
      x === "" ||
      (typeof x === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(x) &&
        !Number.isNaN(Date.parse(x)) &&
        // 2월 31일처럼 없는 날짜가 다음 달로 넘어가지 않게 한다
        new Date(x).toISOString().slice(0, 10) === x),
    "날짜를 연도-월-일 형식으로 입력하세요",
  );
  return x || undefined;
};
// 권한은 정해진 다섯 가지만 공백으로 구분해 받는다. 임의 문자열이 부분 일치로 권한을 얻지 않게 한다.
const rightNames = ["조회", "등록", "변경", "승인", "내보내기"];
export const rightsOf = (x) => {
  const list = required(x).split(/\s+/).filter(Boolean);
  check(
    list.every((r) => rightNames.includes(r)),
    "권한은 조회·등록·변경·승인·내보내기 중에서 선택하세요",
  );
  return rightNames.filter((r) => list.includes(r)).join(" ");
};
// 없는 이메일도 같은 해시 계산을 거쳐 응답 시간으로 계정 존재를 알 수 없게 한다
const decoy = password("izbeau-decoy-password", "decoy");
export function auth(s, a, v, key, me, context = {}) {
  const email = String(v.email || "")
    .trim()
    .toLowerCase();
  const user = s.users.find((u) => u.email === email);
  const target = s.users.find((u) => u.id === v.id);
  if (a === "시연") {
    check(local());
    const u = s.users.find((u) => u.demo && u.id === v.id);
    check(u);
    return start(s, u, key);
  }
  if (a === "로그인" || a === "재설정") {
    s.limits = s.limits.filter((x) => x.at > Date.now() - 600000);
    check(
      s.limits.filter((x) => x.key === hash(email)).length < 8,
      "잠시 후 다시 시도하세요",
    );
    s.limits.push({ at: Date.now(), key: hash(email) });
    if (a === "재설정") {
      // 임시 터널로 공개한 주소에서는 시연 메일함을 열지 않는다. 링크만 아는 외부인이 계정을 가져갈 수 있다.
      check(
        !context.remote,
        "외부 공유 주소에서는 비밀번호 재설정을 사용할 수 없습니다",
      );
      check(
        local() && valid(user) && user.active && !user.demo,
        "시연용 메일을 생성할 수 없습니다",
      );
      return challenge(s, user, true);
    }
    if (!verify(user, v.password))
      return { error: "이메일과 비밀번호를 확인하세요" };
    return start(s, user, key);
  }
  if (["초대 확인", "인증 요청", "활성화"].includes(a)) {
    const c = s.challenges.find((x) => x.key === hash(v.raw));
    const u = s.users.find((x) => x.id === c?.id);
    check(
      c && c.end > Date.now() && valid(u) && c.tries < 5,
      "만료되거나 사용할 수 없는 링크입니다. 관리자에게 재발급을 요청하세요.",
    );
    if (a === "초대 확인") return { email: masked(u.email), reset: c.reset };
    if (a === "인증 요청") {
      check(
        local() && c.sends < 4 && (!c.sent || Date.now() - c.sent >= 60000),
        "1분 이후 재요청하세요. 최대 4회까지 가능합니다.",
      );
      const code = String(randomInt(100000, 1000000));
      c.sent = Date.now();
      c.sends++;
      c.code = hash(code);
      return { mail: code };
    }
    if (!c.sent || Date.now() - c.sent > 300000 || hash(v.code) !== c.code) {
      c.tries++;
      return { error: "인증번호 또는 유효시간을 확인하세요" };
    }
    check(v.password === v.repeat, "비밀번호가 일치하지 않습니다");
    u.password = password(v.password);
    u.active = true;
    u.activated = now();
    invalidate(s, u.id);
    return { go: "/login" };
  }
  check(me);
  const self = s.users.find((x) => x.id === me.id);
  if (a === "로그아웃") {
    s.sessions = s.sessions.filter((x) => x.key !== hash(key));
    return { cookie: "", go: "/login" };
  }
  if (a === "전환") return start(s, self, key, qty(v.index, 0));
  if (a === "프로필") {
    const n = qty(v.avatar);
    check(n <= 30);
    self.avatar = n;
    self.photo = v.photo || null;
    return { message: "프로필을 저장했습니다" };
  }
  check(me.admin && adminActions.includes(a));
  if (a === "공유 기록") {
    check(
      target && ["안내문 복사", "공유창 열기", "공유 취소"].includes(v.event),
    );
    (target.logs ??= []).push({ event: v.event, by: me.id, at: now() });
    return {};
  }
  check(
    self.demo ? v.confirm === self.name : verify(self, v.confirm),
    "재인증에 실패했습니다",
  );
  if (a === "초대 기한") {
    s.inviteHours = qty(v.hours);
    check(s.inviteHours <= 168);
    return {};
  }
  if (a === "계정 등록" || a === "권한 변경") {
    const t = templates().find((x) => x.id === v.template);
    check(
      t && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
      "이메일과 역할을 확인하세요",
    );
    const brand = v.brand || "*";
    check(
      brand === "*"
        ? t.landing !== "/brand"
        : s.brands.some((b) => b.id === brand),
    );
    check(t.role !== "SUPER_ADMIN" || brand === "*");
    const warehouse = v.warehouse || "1센터";
    check(
      warehouse === "*" || centerIds(s).includes(warehouse),
      "허용 센터를 확인하세요",
    );
    const grant = {
      template: t.id,
      brand,
      warehouse,
      rights: t.role === "BRAND_VIEWER" ? "조회" : rightsOf(v.rights),
    };
    const zones = String(v.zones || "")
      .split(/[,\s]+/)
      .filter(Boolean);
    if (zones.length) grant.zones = zones;
    if (v.limit) grant.limit = qty(v.limit);
    check(grant.rights.includes("조회"));
    if (user) {
      check(
        // 기한이 지나 정지된 계정은 권한 변경으로 기한을 고친 뒤 해제한다
        user.id !== me.id && (!user.disabled || a === "권한 변경"),
        "본인 계정 변경 또는 정지 계정은 처리할 수 없습니다",
      );
      const i = user.grants.findIndex(
        (g) => g.brand === brand && g.template === t.id,
      );
      if (a === "권한 변경") {
        check(user.id === v.id);
        user.grants = [grant];
        user.until = dateOrEmpty(v.until);
        reassign(s, user, me.id, "권한 변경 이관");
      } else if (i < 0) user.grants.push(grant);
      else
        return {
          message: "동일 이메일과 담당 범위가 이미 등록되어 있습니다",
          id: user.id,
        };
      invalidate(s, user.id);
      return { message: "기존 계정에 반영했습니다", id: user.id };
    }
    check(a === "계정 등록");
    const n = randomInt(1, 31);
    const u = {
      id: uid("U"),
      name: required(v.name),
      company: required(v.company),
      phone: v.phone,
      email,
      until: dateOrEmpty(v.until),
      active: false,
      initial: n,
      avatar: n,
      grants: [grant],
    };
    s.users.push(u);
    return challenge(s, u);
  }
  check(target && target.id !== me.id);
  if (a === "재발급") {
    check(!target.active);
    return challenge(s, target);
  }
  if (a === "회수") {
    check(!target.active);
    invalidate(s, target.id);
    return { message: "초대를 회수했습니다" };
  }
  if (a === "정지" || a === "해제") {
    if (a === "해제") {
      check(
        !target.until || target.until >= day(),
        "사용 기한이 지났습니다. 권한 변경에서 기한을 먼저 고치세요",
      );
      check(
        !target.grants.every((g) =>
          s.brands.some((b) => b.id === g.brand && b.end && b.end < day()),
        ),
        "계약이 끝난 브랜드 계정입니다. 계약 조건에서 종료일을 먼저 고치세요",
      );
    }
    target.disabled = a === "정지";
    invalidate(s, target.id);
    if (target.disabled) {
      check(
        s.users.some(
          (x) =>
            valid(x) &&
            x.active &&
            x.grants.some((g) => g.template === "superadmin"),
        ),
        "마지막 최고관리자입니다",
      );
      for (const d of [...s.docs, ...s.tasks])
        for (const k of ["worker", "agent"])
          if (d[k] === target.id && !closed(d)) {
            d[k] = (k === "agent" && agentFor(s, d.brand)) || me.id;
            (d.history ??= []).push({
              at: now(),
              action: "관리자 이관",
              by: me.id,
            });
          }
    }
    return { message: a + " 완료" };
  }
  check(false);
}
