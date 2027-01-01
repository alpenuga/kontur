import { useEffect, useRef, useState } from "react";
import Workbench from "./components/Workbench";
import DeployGuide from "./components/DeployGuide";
import lightTable from "./assets/lighttable.jpg";

/* ------------------------------------------------------------------ рамка */
function SheetFrame() {
  return (
    <div className="sheet-frame" aria-hidden="true">
      <span className="tick top-0 left-0 h-px w-6" />
      <span className="tick top-0 left-0 h-6 w-px" />
      <span className="tick top-0 right-0 h-px w-6" />
      <span className="tick top-0 right-0 h-6 w-px" />
      <span className="tick bottom-0 left-0 h-px w-6" />
      <span className="tick bottom-0 left-0 h-6 w-px" />
      <span className="tick right-0 bottom-0 h-px w-6" />
      <span className="tick right-0 bottom-0 h-6 w-px" />
      <div className="absolute top-1/2 left-1.5 hidden -translate-y-1/2 lg:block">
        <span className="label vtext text-ink/35">КОНТУР · ЛИСТ 1</span>
      </div>
      <div className="absolute top-1/2 right-1.5 hidden -translate-y-1/2 lg:block">
        <span className="label vtext text-ink/35">РАСТЕР → ВЕКТОР</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- знак */
function Mark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect x="3" y="3" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="2" />
      <path
        d="M8 30 L16 15 L23 23 L32 9"
        fill="none"
        stroke="#D8391B"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="15" r="2.6" fill="currentColor" />
      <circle cx="23" cy="23" r="2.6" fill="currentColor" />
      <circle cx="32" cy="9" r="3.4" fill="#D8391B" />
    </svg>
  );
}

/* ------------------------------------------------------------- диаграммы */
function DiagramContour() {
  return (
    <svg viewBox="0 0 120 72" className="h-[72px] w-full" aria-hidden="true">
      <rect width="120" height="72" fill="none" />
      <g fill="none" stroke="#14130E" strokeWidth="1.4">
        <path d="M14 56C22 30 40 12 62 12s36 16 42 40" />
        <path d="M26 56c6-18 18-30 34-30s28 10 34 26" />
        <path d="M38 56c4-11 12-18 22-18s18 6 22 16" />
      </g>
      <path d="M14 56h90" stroke="#D8391B" strokeWidth="1.6" />
      <circle cx="62" cy="12" r="2.6" fill="#D8391B" />
      <circle cx="60" cy="38" r="2.6" fill="#D8391B" />
    </svg>
  );
}
function DiagramMosaic() {
  const cells = [];
  for (let y = 0; y < 6; y++)
    for (let x = 0; x < 10; x++) {
      const on = (x * 7 + y * 3) % 5;
      cells.push(
        <rect
          key={`${x}-${y}`}
          x={x * 12}
          y={y * 12}
          width="11"
          height="11"
          fill={on === 0 ? "#D8391B" : on === 1 ? "#14130E" : "#14130E"}
          opacity={on === 0 ? 1 : on === 1 ? 0.75 : on === 2 ? 0.35 : on === 3 ? 0.16 : 0.07}
        />,
      );
    }
  return (
    <svg viewBox="0 0 120 72" className="h-[72px] w-full" aria-hidden="true">
      {cells}
    </svg>
  );
}
function DiagramEmbed() {
  return (
    <svg viewBox="0 0 120 72" className="h-[72px] w-full" aria-hidden="true">
      <rect x="1" y="1" width="118" height="70" fill="none" stroke="#14130E" strokeWidth="1.4" />
      <g fill="#14130E" opacity="0.5">
        {Array.from({ length: 26 }).map((_, i) => (
          <rect key={i} x={8 + (i % 13) * 8} y={22 + Math.floor(i / 13) * 9} width="6" height="6" />
        ))}
      </g>
      <path d="M8 14h44" stroke="#D8391B" strokeWidth="3" />
      <path d="M8 60h30" stroke="#14130E" strokeWidth="3" opacity="0.35" />
    </svg>
  );
}

const MODE_STORY = [
  {
    n: "01",
    name: "ТРАССИРОВКА",
    span: "lg:col-span-6",
    text: "Картинка режется на плоские цветовые слоя (медианный раскрой, 2–12 цветов), каждый слой обводится по контуру, петли упрощаются алгоритмом Рамера — Дугласа — Пекю и сглаживаются в квадратичные кривые. На выходе — только <code>&lt;path&gt;</code>. Это режим для логотипов, иконок, надписей и плакатов: минимальный вес и безграничное масштабирование.",
    diagram: <DiagramContour />,
  },
  {
    n: "02",
    name: "МОЗАИКА",
    span: "lg:col-span-3",
    text: "Честная сетка: цвет ячейки усредняется, соседние ячейки одного цвета сливаются в один <code>&lt;rect&gt;</code>. Для фотографий и фактур, где геометрия контура бессмысленна.",
    diagram: <DiagramMosaic />,
  },
  {
    n: "03",
    name: "ВСТРОЙКА",
    span: "lg:col-span-3",
    text: "Оригинальные байты уходят внутрь SVG как base64. Формат, цвета и прозрачность сохраняются точь-в-точь.",
    diagram: <DiagramEmbed />,
  },
];



type InstallEvent = Event & { prompt: () => void; userChoice: Promise<unknown> };

export default function App() {
  const [installEvt, setInstallEvt] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [online, setOnline] = useState(true);
  const mainRef = useRef<HTMLElement>(null);

  /* service worker + манифест */
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      const register = () => navigator.serviceWorker.register("sw.js").catch(() => undefined);
      const t = window.setTimeout(register, 700);
      return () => window.clearTimeout(t);
    }
  }, []);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as InstallEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setInstallEvt(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) setInstalled(true);
    setOnline(navigator.onLine);
    window.addEventListener("online", () => setOnline(true));
    window.addEventListener("offline", () => setOnline(false));
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  /* если статический манифест недоступен — подставляем blob-версию */
  useEffect(() => {
    let alive = true;
    fetch("manifest.webmanifest")
      .then((r) => {
        if (!r.ok) throw new Error("нет манифеста");
      })
      .catch(() => {
        const existing = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
        if (!alive || existing?.href.startsWith("blob:")) return;
        const icon =
          "data:image/svg+xml;base64," +
          btoa(
            String.fromCharCode(
              ...new TextEncoder().encode(
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#F3F0E6"/><rect x="84" y="104" width="344" height="304" fill="none" stroke="#14130E" stroke-width="28"/><path d="M96 452 416 132" stroke="#D8391B" stroke-width="34" stroke-linecap="round"/></svg>',
              ),
            ),
          );
        const blob = new Blob(
          [
            JSON.stringify({
              name: "КОНТУР — картинка в SVG",
              short_name: "КОНТУР",
              start_url: "./",
              scope: "./",
              display: "standalone",
              theme_color: "#F3F0E6",
              background_color: "#F3F0E6",
              icons: [{ src: icon, sizes: "512x512", type: "image/svg+xml", purpose: "any maskable" }],
            }),
          ],
          { type: "application/manifest+json" },
        );
        const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
        if (link) link.href = URL.createObjectURL(blob);
      });
    return () => {
      alive = false;
    };
  }, []);

  /* проявление секций при прокрутке */
  useEffect(() => {
    const els = mainRef.current?.querySelectorAll<HTMLElement>(".reveal");
    if (!els?.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.06 },
    );
    els.forEach((el, i) => {
      el.style.animationDelay = `${Math.min(i % 4, 3) * 70}ms`;
      io.observe(el);
    });
    return () => io.disconnect();
  }, []);

  const doInstall = async () => {
    if (!installEvt) return;
    installEvt.prompt();
    await installEvt.userChoice;
    setInstallEvt(null);
  };

  return (
    <div className="relative min-h-screen">
      <SheetFrame />

      <header className="px-4 pt-5 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-[1500px]">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 border-b-2 border-ink pb-3">
            <a href="#top" className="flex items-center gap-3 text-ink">
              <Mark className="h-10 w-10" />
              <span>
                <span className="font-display block text-[22px] leading-none font-black tracking-[-0.04em]">
                  КОНТУР
                </span>
                <span className="label mt-1 block text-ink/50">станция растер → вектор</span>
              </span>
            </a>

            <nav className="label flex flex-wrap items-center gap-x-5 gap-y-2 text-ink/60">
              <a className="transition-colors hover:text-signal" href="#stanzia">
                рабочий лист
              </a>
              <a className="transition-colors hover:text-signal" href="#rezhimy">
                режимы
              </a>
              <a className="transition-colors hover:text-signal" href="#oflayn">
                офлайн / PWA
              </a>
              <a className="transition-colors hover:text-signal" href="#github">
                github / деплой
              </a>
              <span className="flex items-center gap-1.5 text-ink/40">
                <span
                  className={`inline-block h-2 w-2 ${online ? "bg-signal" : "bg-ink/30"}`}
                  aria-hidden="true"
                />
                {online ? "сеть есть" : "автономно"}
              </span>
            </nav>

            {installed ? (
              <span className="label border border-ink/30 px-4 py-2.5 text-ink/50">
                установлено ✓
              </span>
            ) : installEvt ? (
              <button
                type="button"
                onClick={doInstall}
                className="label border border-ink bg-ink px-4 py-2.5 text-paper transition-colors hover:bg-signal"
              >
                установить PWA
              </button>
            ) : (
              <a
                href="#oflayn"
                className="label border border-ink px-4 py-2.5 transition-colors hover:bg-ink hover:text-paper"
              >
                как установить
              </a>
            )}
          </div>

          <div className="label flex flex-wrap justify-between gap-x-6 gap-y-1 py-2 text-ink/40">
            <span>лист 1 / формат A1</span>
            <span>расчёт локально · без сервера</span>
            <span>svg 1.1 · image/svg+xml</span>
            <span>v1.0.0 · MIT</span>
          </div>
        </div>
      </header>

      <main ref={mainRef} id="top">
        {/* ---------------------------------------------------------- герой */}
        <section className="px-4 pt-6 pb-10 sm:px-8 lg:px-12">
          <div className="mx-auto grid max-w-[1500px] items-end gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(260px,320px)]">
            <h1 className="font-display text-[clamp(2.5rem,8vw,8.5rem)] leading-[0.84] font-black tracking-[-0.045em] uppercase">
              <span className="block">Картинка</span>
              <span className="stroke-type block">становится</span>
              <span className="block text-signal">контуром</span>
            </h1>

            <div className="border-l-2 border-ink pl-5">
              <p className="font-sans text-[15px] leading-[1.6] text-ink/85">
                Загрузите файл любого raster-формата — и получите готовый{" "}
                <span className="font-mono text-signal">&lt;svg&gt;</span> для вставки в вёрстку,
                макет или письмо. Три режима на выбор: аккуратная трассировка контуров, честная
                мозаика или вшивание оригинала внутрь вектора.
              </p>
              <dl className="mt-5 border-t border-ink/25">
                {[
                  ["Обработка", "в браузере, 0 запросов"],
                  ["Вывод", "SVG 1.1 + viewBox исходника"],
                  ["Режимы", "трассировка · мозаика · встройка"],
                ].map(([k, v]) => (
                  <div key={k} className="flex gap-4 border-b border-ink/25 py-2">
                    <dt className="label w-24 shrink-0 text-ink/45">{k}</dt>
                    <dd className="num text-[12px] leading-snug">{v}</dd>
                  </div>
                ))}
              </dl>
              <a
                href="#stanzia"
                className="label mt-5 inline-flex items-center gap-2 bg-signal px-4 py-3 text-paper transition-colors hover:bg-ink"
              >
                открыть рабочий лист
                <span aria-hidden="true">↓</span>
              </a>
            </div>
          </div>

          <div className="mx-auto mt-8 max-w-[1500px] border-y border-ink py-2.5">
            <p className="label flex flex-wrap gap-x-4 gap-y-1 text-ink/55">
              {["PNG", "JPG", "WEBP", "GIF", "BMP", "AVIF", "TIFF", "ICO", "SVG"].map((f, i) => (
                <span key={f} className={i % 3 === 0 ? "text-signal" : ""}>
                  {f}
                </span>
              ))}
              <span className="text-ink/35">— и любой другой, что откроет браузер</span>
            </p>
          </div>
        </section>

        <Workbench />

        {/* ------------------------------------------------------------ полоса */}
        <section className="reveal relative my-4 h-[42vh] min-h-[280px] overflow-hidden border-y-2 border-ink">
          <img
            src={lightTable}
            alt="Чертёжный световой стол с калькой и скальпелем"
            className="absolute inset-0 h-full w-full object-cover"
            style={{ filter: "grayscale(1) contrast(1.12) brightness(1.02)" }}
          />
          <div className="absolute inset-0 bg-signal/30 mix-blend-multiply" />
          <div className="absolute inset-0 bg-paper/25 mix-blend-screen" />
          <div className="absolute inset-0 bg-gradient-to-r from-paper/85 via-transparent to-paper/85" />
          <div className="relative mx-auto flex h-full max-w-[1500px] items-center px-4 sm:px-8 lg:px-12">
            <div className="max-w-xl border border-ink bg-paper/95 px-5 py-5 backdrop-blur-[2px]">
              <p className="label text-ink/45">От исходника к контуру</p>
              <p className="font-display mt-2 text-[clamp(1.15rem,2.6vw,2rem)] leading-[1.05] font-bold uppercase">
                Растер лежит пикселями.
                <br />
                <span className="text-signal">Вектор идёт линией.</span>
              </p>
              <p className="font-mono mt-3 text-[12px] leading-relaxed text-ink/65">
                Тот же файл, что вы перетащили на подложку, превращается в набор путей — и
                остаётся у вас: никакой загрузки на чужой сервер.
              </p>
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------- режимы */}
        <section id="rezhimy" className="px-4 py-16 sm:px-8 lg:px-12">
          <div className="mx-auto max-w-[1500px]">
            <div className="reveal flex flex-wrap items-end justify-between gap-4 border-b border-ink pb-3">
              <h2 className="font-display text-[clamp(1.8rem,5vw,3.4rem)] leading-[0.9] font-black tracking-[-0.03em] uppercase">
                Три режима
              </h2>
              <p className="label max-w-md text-ink/55">
                переключаются на рабочем листе · параметры пересчитываются на лету
              </p>
            </div>

            <div className="mt-8 grid gap-px bg-ink/25 lg:grid-cols-12">
              {MODE_STORY.map((m) => (
                <article
                  key={m.n}
                  className={`reveal ${m.span} flex flex-col gap-4 bg-paper p-5`}
                >
                  <div className="flex items-baseline gap-3">
                    <span className="num text-[13px] text-signal">{m.n}</span>
                    <h3 className="font-display text-[clamp(1.1rem,2vw,1.6rem)] leading-none font-bold tracking-[-0.02em] uppercase">
                      {m.name}
                    </h3>
                  </div>
                  <div className="border border-ink/25 bg-paper-2 p-3">{m.diagram}</div>
                  <p
                    className="font-mono text-[12px] leading-[1.7] text-ink/70"
                    dangerouslySetInnerHTML={{ __html: m.text }}
                  />
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------- PWA */}
        <section id="oflayn" className="px-4 pb-16 sm:px-8 lg:px-12">
          <div className="mx-auto max-w-[1500px] border-2 border-ink bg-plate text-paper">
            <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
              <div className="border-b border-paper/20 p-6 sm:p-9 lg:border-r lg:border-b-0">
                <p className="label text-signal">PWA · манифест · service worker</p>
                <h2 className="font-display mt-3 text-[clamp(1.7rem,4.4vw,3rem)] leading-[0.92] font-black uppercase">
                  Ставится на рабочий
                  <br />
                  <span className="text-signal">стол и работает офлайн</span>
                </h2>
                <p className="font-mono mt-4 max-w-xl text-[12.5px] leading-[1.7] text-paper/70">
                  Кэш отдаёт приложение даже без сети: service worker хранит оболочку, а весь
                  расчёт — декодирование, квантование, трассировку — выполняет ваше устройство.
                  После первой установки интернет больше не нужен.
                </p>

                <ul className="mt-6 grid gap-px bg-paper/15 sm:grid-cols-2">
                  {[
                    ["Установка", "одним нажатием, без магазина"],
                    ["Офлайн", "service worker cache-first"],
                    ["Приватность", "файлы никуда не отправляются"],
                    ["Вес", "один самодостаточный HTML"],
                  ].map(([k, v]) => (
                    <li key={k} className="bg-plate px-4 py-3">
                      <div className="label text-paper/45">{k}</div>
                      <div className="num mt-1 text-[13px]">{v}</div>
                    </li>
                  ))}
                </ul>

                <div className="mt-7 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={doInstall}
                    disabled={installed || !installEvt}
                    className="label bg-signal px-5 py-3 text-paper transition-colors hover:bg-paper hover:text-signal disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    {installed ? "приложение установлено ✓" : "установить приложение"}
                  </button>
                  <span className="label max-w-[16rem] leading-[1.6] text-paper/45">
                    {installEvt
                      ? "готово к установке"
                      : "или в меню браузера: ⋮ → «Установить приложение». iOS: «Поделиться» → «На экран “Домой”»"}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-center p-6 sm:p-9">
                <svg viewBox="0 0 300 300" className="w-full max-w-[340px]" aria-hidden="true">
                  <rect
                    x="78"
                    y="14"
                    width="144"
                    height="272"
                    rx="14"
                    fill="none"
                    stroke="#F3F0E6"
                    strokeWidth="2"
                    opacity="0.75"
                  />
                  <rect x="94" y="44" width="112" height="212" fill="#F3F0E6" opacity="0.08" />
                  <g stroke="#F3F0E6" strokeWidth="1" opacity="0.4">
                    <path d="M94 74h112M94 226h112M104 44v212" />
                  </g>
                  <path
                    d="M110 210 L136 150 L160 178 L192 96"
                    fill="none"
                    stroke="#D8391B"
                    strokeWidth="3"
                    strokeLinejoin="round"
                  />
                  <circle cx="136" cy="150" r="4.5" fill="#D8391B" />
                  <circle cx="160" cy="178" r="4.5" fill="#D8391B" />
                  <circle cx="192" cy="96" r="5.5" fill="#D8391B" />
                  <path
                    d="M150 250v26m0 0-11-11m11 11 11-11"
                    fill="none"
                    stroke="#F3F0E6"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <text
                    x="150"
                    y="34"
                    textAnchor="middle"
                    fill="#F3F0E6"
                    opacity="0.6"
                    fontFamily="IBM Plex Mono, monospace"
                    fontSize="10"
                    letterSpacing="2"
                  >
                    КОНТУР
                  </text>
                </svg>
              </div>
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------- github */}
        <section id="github" className="px-4 pb-16 sm:px-8 lg:px-12">
          <div className="mx-auto max-w-[1500px]">
            <div className="reveal flex flex-wrap items-end justify-between gap-4 border-b border-ink pb-3">
              <h2 className="font-display text-[clamp(1.8rem,5vw,3.4rem)] leading-[0.9] font-black tracking-[-0.03em] uppercase">
                Укладываем на GitHub
              </h2>
              <p className="label max-w-md text-ink/55">
                два маршрута · вручную через браузер · или сборка dist прямо на GitHub
              </p>
            </div>

            <DeployGuide />
          </div>
        </section>
      </main>

      <footer className="border-t-2 border-ink px-4 pt-5 pb-12 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-[1500px]">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-center gap-3">
              <Mark className="h-9 w-9" />
              <div>
                <div className="font-display text-[17px] leading-none font-black tracking-[-0.04em]">
                  КОНТУР
                </div>
                <div className="label mt-1 text-ink/45">станция растер → вектор</div>
              </div>
            </div>
            <div className="label leading-[1.7] text-ink/55">
              лицензия MIT
              <br />
              открытый исходный код
            </div>
            <div className="label leading-[1.7] text-ink/55">
              расчёт только в браузере
              <br />
              файлы остаются у вас
            </div>
            <div className="label leading-[1.7] text-ink/55 sm:text-right">
              2026 · без трекеров
              <br />
              <a href="#top" className="text-signal hover:underline">
                наверх ↑
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
