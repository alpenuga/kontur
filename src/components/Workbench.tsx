import { useCallback, useEffect, useRef, useState } from "react";
import emblemUrl from "../assets/sample-emblem.jpg";
import stillUrl from "../assets/sample-still.jpg";
import {
  bytesLabel,
  copyText,
  convert,
  DEFAULT_OPTIONS,
  downloadSvg,
  loadSource,
  type Options,
  type Result,
  type Source,
} from "../lib/vector";

const MODES: { id: Options["mode"]; n: string; name: string }[] = [
  { id: "trace", n: "01", name: "ТРАССИРОВКА" },
  { id: "mosaic", n: "02", name: "МОЗАИКА" },
  { id: "embed", n: "03", name: "ВСТРОЙКА" },
];

const SAMPLES = [
  { url: emblemUrl, name: "ласточка-эмблема.png", label: "ЭМБЛЕМА" },
  { url: stillUrl, name: "чайник-натюрморт.jpg", label: "НАТЮРМОРТ" },
];

function Slider(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (v: number) => void;
}) {
  const { label, value, min, max, step = 1, suffix = "", onChange } = props;
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-2">
        <span className="label text-ink/60">{label}</span>
        <span className="num text-[13px] font-medium">
          {value}
          <span className="text-ink/45">{suffix}</span>
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

function Toggle(props: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => props.onChange(!props.on)}
      aria-pressed={props.on}
      className="flex w-full items-center justify-between gap-3 border border-ink/25 px-2.5 py-2 text-left transition-colors hover:border-ink/70 hover:bg-ink/[0.04]"
    >
      <span className="label text-ink/70">{props.label}</span>
      <span
        className={`grid h-4 w-4 shrink-0 place-items-center border ${
          props.on ? "border-ink bg-signal" : "border-ink/40 bg-transparent"
        }`}
      >
        {props.on && (
          <svg viewBox="0 0 10 10" className="h-2.5 w-2.5" aria-hidden="true">
            <path d="M1 5.4 3.8 8 9 1.6" fill="none" stroke="#F3F0E6" strokeWidth="2" />
          </svg>
        )}
      </span>
    </button>
  );
}

function Cell(props: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div
      className={`border-b border-r border-ink/25 px-3 py-2.5 ${
        props.wide ? "col-span-2" : ""
      }`}
    >
      <div className="label mb-1.5 text-ink/45">{props.label}</div>
      <div className="num truncate text-[15px] leading-tight font-medium">{props.children}</div>
    </div>
  );
}

export default function Workbench() {
  const [source, setSource] = useState<Source | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [opt, setOpt] = useState<Options>(DEFAULT_OPTIONS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [seq, setSeq] = useState(0);
  const [copied, setCopied] = useState(false);
  const [drag, setDrag] = useState(false);
  const [ready, setReady] = useState(false);
  const srcRef = useRef<Source | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  // первый расчёт запускаем, когда лист близко к экрану — чтобы стрелка пера
  // была видна, а не прошла где-то под героем
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) {
      setReady(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setReady(true);
          io.disconnect();
        }
      },
      { rootMargin: "160px 0px" },
    );
    io.observe(el);
    const safety = window.setTimeout(() => setReady(true), 5000);
    return () => {
      io.disconnect();
      window.clearTimeout(safety);
    };
  }, []);

  const adopt = useCallback(async (input: File | Blob | string, name?: string) => {
    setError("");
    setBusy(true);
    try {
      const s = await loadSource(input, name);
      if (srcRef.current?.objectUrl) URL.revokeObjectURL(srcRef.current.objectUrl);
      srcRef.current = s;
      setSource(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось открыть файл");
      setBusy(false);
    }
  }, []);

  const clear = useCallback(() => {
    if (srcRef.current?.objectUrl) URL.revokeObjectURL(srcRef.current.objectUrl);
    srcRef.current = null;
    setSource(null);
    setResult(null);
    setError("");
    setBusy(false);
  }, []);

  // первый запуск — образец, чтобы лист не был пустым
  useEffect(() => {
    void adopt(SAMPLES[0].url, SAMPLES[0].name);
  }, [adopt]);

  // пересчёт при смене исходника или параметров
  useEffect(() => {
    if (!source || !ready) return;
    let alive = true;
    setBusy(true);
    const t = window.setTimeout(async () => {
      try {
        const r = await convert(source, opt);
        if (!alive) return;
        setResult(r);
        setSeq((s) => s + 1);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Ошибка преобразования");
      } finally {
        if (alive) setBusy(false);
      }
    }, 130);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [source, opt, ready]);

  // вставка из буфера обмена
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const it of items) {
        if (it.type.startsWith("image/")) {
          const f = it.getAsFile();
          if (f) {
            e.preventDefault();
            void adopt(f, f.name || "вставка.png");
          }
          return;
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [adopt]);

  const onFiles = (files: FileList | null) => {
    const f = files?.[0];
    if (f) void adopt(f, f.name);
  };

  const doCopy = async () => {
    if (!result) return;
    const ok = await copyText(result.svg);
    setCopied(ok);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const ratio =
    result && result.srcBytes > 0 ? Math.round((result.svgBytes / result.srcBytes) * 100) : 0;
  const lineCount = result ? result.svg.split("\n").length : 0;

  const shownCode = (() => {
    if (!result) return [];
    let s = result.svg;
    let cut = false;
    if (s.length > 30000) {
      s = s.slice(0, 30000);
      cut = true;
    }
    return s
      .split("\n")
      .slice(0, 320)
      .map((l) => (l.length > 1600 ? l.slice(0, 1600) + " ⋯" : l))
      .concat(cut ? ["⋯  код обрезан для экрана — полная версия в «СКОПИРОВАТЬ»"] : []);
  })();

  return (
    <section id="stanzia" className="relative px-4 pb-16 sm:px-8 lg:px-12">
      <div className="mx-auto max-w-[1500px]">
        {/* шапка-линейка станции */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink pb-3">
          <h2 className="font-display text-[clamp(1.8rem,5vw,3.4rem)] leading-[0.9] font-black tracking-[-0.03em] uppercase">
            Рабочий <span className="text-signal">лист</span>
          </h2>
          <p className="label max-w-md text-ink/55">
            Перетащите файл сюда · Ctrl+V из буфера · расчёт идёт в браузере
          </p>
        </div>

        <div
          ref={stageRef}
          className={`mt-6 border bg-paper transition-colors ${
            drag ? "border-signal" : "border-ink"
          }`}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            onFiles(e.dataTransfer.files);
          }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_290px_minmax(0,1fr)]">
            {/* ---------------------------------------------------- исходник */}
            <div className="border-b border-ink/70 lg:border-r lg:border-b-0">
              <div className="flex items-center justify-between gap-3 border-b border-ink/70 bg-paper-2 px-3 py-2">
                <span className="label">Исходник · растер</span>
                <span className="num text-[11px] text-blueprint">
                  {source ? `↔ ${source.w} × ${source.h} px` : "—"}
                </span>
              </div>

              <div className="checker relative grid min-h-[300px] place-items-center bg-plate p-4 sm:min-h-[380px] lg:min-h-[460px]">
                {source ? (
                  <img
                    src={source.img.src}
                    alt={source.name}
                    className="max-h-[360px] w-auto max-w-full object-contain shadow-[0_18px_40px_-24px_rgba(0,0,0,0.9)]"
                  />
                ) : (
                  <div className="max-w-xs border border-dashed border-paper/30 px-6 py-10 text-center">
                    <p className="label text-paper/70">Источник пуст</p>
                    <p className="mt-2 font-mono text-[12px] text-paper/40">
                      Положите картинку на подложку
                    </p>
                  </div>
                )}

                {error && (
                  <p className="absolute inset-x-3 bottom-3 border border-signal bg-signal/15 px-3 py-2 font-mono text-[11px] leading-snug text-paper">
                    {error}
                  </p>
                )}
                {busy && !error && (
                  <span className="label blink absolute top-3 left-3 bg-signal px-2 py-1 text-paper">
                    Читаю
                  </span>
                )}
                <span className="label absolute right-3 bottom-3 text-paper/40">
                  {source?.name ?? "—"}
                </span>
              </div>

              <div className="flex flex-wrap items-stretch gap-px border-t border-ink/70 bg-ink/70">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="label grow bg-signal px-4 py-3 text-paper transition-colors hover:bg-ink"
                >
                  Выбрать файл
                </button>
                <button
                  type="button"
                  onClick={clear}
                  className="label bg-paper px-4 py-3 text-ink/70 transition-colors hover:bg-paper-3"
                >
                  Очистить
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*,.svg,.avif,.tif,.tiff,.ico,.bmp,.webp"
                  className="hidden"
                  onChange={(e) => onFiles(e.target.files)}
                />
              </div>

              <div className="flex items-center gap-3 border-t border-ink/25 px-3 py-2.5">
                <span className="label shrink-0 text-ink/45">Образцы</span>
                <div className="flex gap-2">
                  {SAMPLES.map((s) => (
                    <button
                      key={s.name}
                      type="button"
                      onClick={() => void adopt(s.url, s.name)}
                      className="group flex items-center gap-2 border border-ink/30 px-2 py-1 transition-colors hover:border-ink hover:bg-paper-2"
                    >
                      <img src={s.url} alt="" className="h-6 w-6 object-cover grayscale" />
                      <span className="label text-ink/60 group-hover:text-ink">{s.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* ------------------------------------------------------- рейка */}
            <div className="border-b border-ink/70 bg-paper-2 lg:border-r lg:border-b-0">
              <div className="border-b border-ink/70 px-3 py-2">
                <span className="label">Управление</span>
              </div>

              <div className="border-b border-ink/25 p-3">
                <div className="label mb-2 text-ink/45">Режим</div>
                <div className="flex flex-col gap-px bg-ink/25">
                  {MODES.map((m) => {
                    const on = opt.mode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setOpt((o) => ({ ...o, mode: m.id }))}
                        className={`flex items-baseline gap-2 px-2.5 py-2.5 text-left transition-colors ${
                          on ? "bg-ink text-paper" : "bg-paper hover:bg-paper-3"
                        }`}
                      >
                        <span className={`num text-[11px] ${on ? "text-signal" : "text-ink/40"}`}>
                          {m.n}
                        </span>
                        <span className="label">{m.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-3 border-b border-ink/25 p-3">
                {opt.mode === "trace" && (
                  <>
                    <Slider
                      label="Цвета"
                      value={opt.colors}
                      min={2}
                      max={12}
                      onChange={(v) => setOpt((o) => ({ ...o, colors: v }))}
                    />
                    <Slider
                      label="Детализация"
                      value={opt.detail}
                      min={60}
                      max={400}
                      step={10}
                      suffix=" px"
                      onChange={(v) => setOpt((o) => ({ ...o, detail: v }))}
                    />
                    <Slider
                      label="Сглаживание"
                      value={opt.epsilon}
                      min={0}
                      max={4}
                      step={0.2}
                      onChange={(v) => setOpt((o) => ({ ...o, epsilon: v }))}
                    />
                    <Toggle
                      label="Гладкие кривые"
                      on={opt.smooth}
                      onChange={(v) => setOpt((o) => ({ ...o, smooth: v }))}
                    />
                  </>
                )}

                {opt.mode === "mosaic" && (
                  <>
                    <Slider
                      label="Ячейка"
                      value={opt.cell}
                      min={2}
                      max={24}
                      suffix=" px"
                      onChange={(v) => setOpt((o) => ({ ...o, cell: v }))}
                    />
                    <Slider
                      label="Цвета"
                      value={opt.colors}
                      min={2}
                      max={16}
                      onChange={(v) => setOpt((o) => ({ ...o, colors: v }))}
                    />
                    <p className="font-mono text-[11px] leading-relaxed text-ink/50">
                      Горизонтальные ряды одинакового цвета сливаются в один &lt;rect&gt; — так
                      файл меньше.
                    </p>
                  </>
                )}

                {opt.mode === "embed" && (
                  <p className="font-mono text-[11px] leading-relaxed text-ink/60">
                    Исходные байты вшиваются в &lt;svg&gt; как{" "}
                    <span className="text-signal">data:image/*;base64</span>. Ничего не
                    пересчитывается: формат, цвета и прозрачность сохраняются точно.
                    <br />
                    <br />
                    Такой SVG вставляется как обычный код, но внутри хранит картинку —
                    размер файла будет больше оригинала.
                  </p>
                )}

                {opt.mode !== "embed" && (
                  <Toggle
                    label="Подложка фона"
                    on={opt.background}
                    onChange={(v) => setOpt((o) => ({ ...o, background: v }))}
                  />
                )}
              </div>

              <div className="flex items-start gap-2 p-3">
                <svg viewBox="0 0 16 16" className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true">
                  <path
                    d="M8 1.5 14 4v4.2c0 3.3-2.4 5.6-6 6.3-3.6-.7-6-3-6-6.3V4Z"
                    fill="none"
                    stroke="#14130E"
                    strokeWidth="1.3"
                  />
                  <path d="M5.4 8.2 7.3 10l3.4-3.6" fill="none" stroke="#D8391B" strokeWidth="1.6" />
                </svg>
                <p className="label leading-[1.5] text-ink/55">
                  Ни один байт не уходит в сеть
                </p>
              </div>
            </div>

            {/* ----------------------------------------------------- результат */}
            <div className="border-b border-ink/70 lg:border-b-0">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/70 bg-paper-2 px-3 py-2">
                <span className="label">
                  Результат · {MODES.find((m) => m.id === opt.mode)?.name}
                </span>
                <span className="flex items-center gap-2">
                  {busy && <span className="label text-signal">вычисляю…</span>}
                  <button
                    type="button"
                    onClick={doCopy}
                    disabled={!result}
                    className="label border border-ink px-2.5 py-1 transition-colors hover:bg-ink hover:text-paper disabled:opacity-30"
                  >
                    {copied ? "скопировано ✓" : "копировать"}
                  </button>
                  <button
                    type="button"
                    onClick={() => result && downloadSvg(result.svg, source?.name ?? "kontur")}
                    disabled={!result}
                    className="label border border-ink bg-signal px-2.5 py-1 text-paper transition-colors hover:bg-ink disabled:opacity-30"
                  >
                    .svg
                  </button>
                </span>
              </div>

              <div className="checker relative grid min-h-[300px] place-items-center overflow-hidden bg-plate p-4 sm:min-h-[380px] lg:min-h-[460px]">
                {result ? (
                  <div
                    key={seq}
                    className="plot w-full [&>svg]:mx-auto [&>svg]:h-auto [&>svg]:w-full [&>svg]:max-h-[440px]"
                    dangerouslySetInnerHTML={{ __html: result.preview }}
                  />
                ) : (
                  <div className="max-w-xs border border-dashed border-paper/30 px-6 py-10 text-center">
                    <p className="label text-paper/70">Лист пуст</p>
                    <p className="mt-2 font-mono text-[12px] text-paper/40">
                      Ожидание исходника
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink/70 px-3 py-2.5">
                <span className="label text-ink/55">
                  {result ? `${result.layers} сл. · ${result.nodes} узлов` : "—"}
                </span>
                <span className="num text-[11px] text-ink/55">
                  {result ? `${result.ms.toFixed(0)} мс · ${bytesLabel(result.svgBytes)}` : "—"}
                </span>
              </div>

              {/* --------------------------------------------------- палитра */}
              <div className="flex flex-wrap items-center gap-2 border-t border-ink/25 px-3 py-2.5">
                <span className="label shrink-0 text-ink/45">Палитра</span>
                {result && result.palette.length ? (
                  result.palette.map((c) => (
                    <span key={c} className="flex items-center gap-1">
                      <span
                        className="inline-block h-4 w-4 border border-ink/50"
                        style={{ background: c }}
                      />
                      <span className="num text-[10px] text-ink/50">{c}</span>
                    </span>
                  ))
                ) : (
                  <span className="num text-[11px] text-ink/35">без пересчёта цвета</span>
                )}
              </div>
            </div>
          </div>

          {/* ------------------------------------------------------- штамп */}
          <div className="grid grid-cols-2 border-t border-ink/70 sm:grid-cols-4 lg:grid-cols-8">
            <Cell label="Файл" wide>
              <span className="block truncate">{source?.name ?? "—"}</span>
            </Cell>
            <Cell label="Формат">
              {(source?.type.split("/")[1] ?? "—").toUpperCase().replace("JPEG", "JPG")}
            </Cell>
            <Cell label="Размер">
              {source ? `${source.w}×${source.h}` : "—"}
            </Cell>
            <Cell label="Источник">
              {result && result.srcBytes ? bytesLabel(result.srcBytes) : "—"}
            </Cell>
            <Cell label="SVG">{result ? bytesLabel(result.svgBytes) : "—"}</Cell>
            <Cell label="Изменение">
              {result && result.srcBytes > 0 ? (
                <span className={ratio <= 100 ? "" : "text-signal"}>
                  {ratio <= 100 ? `−${100 - ratio}%` : `+${ratio - 100}%`}
                </span>
              ) : (
                "—"
              )}
            </Cell>
            <Cell label="Кадр">{result ? `${result.gw}×${result.gh}` : "—"}</Cell>
            <Cell label="Слоёв">{result ? result.layers : "—"}</Cell>
            <Cell label="Узлов">{result ? result.nodes : "—"}</Cell>
            <Cell label="Строк кода">{result ? lineCount : "—"}</Cell>
            <Cell label="Режим">{MODES.find((m) => m.id === opt.mode)?.name ?? "—"}</Cell>
            <Cell label="Время">{result ? `${result.ms.toFixed(0)} мс` : "—"}</Cell>
            <Cell label="Обработка">
              <span className="text-signal">в браузере</span>
            </Cell>
            <Cell label="Вывод">
              <span className="text-ink/60">SVG 1.1</span>
            </Cell>
            <Cell label="Сетка">
              <span className="text-ink/60">24 px</span>
            </Cell>
          </div>
        </div>

        {/* --------------------------------------------------------- код */}
        <div className="mt-8 border border-ink bg-plate">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-paper/20 px-3 py-2">
            <span className="label text-paper/70">Код для вставки · image/svg+xml</span>
            <span className="flex gap-2">
              <button
                type="button"
                onClick={doCopy}
                disabled={!result}
                className="label border border-paper/40 px-2.5 py-1 text-paper transition-colors hover:bg-paper hover:text-plate disabled:opacity-30"
              >
                {copied ? "скопировано ✓" : "копировать"}
              </button>
              <button
                type="button"
                onClick={() => result && downloadSvg(result.svg, source?.name ?? "kontur")}
                disabled={!result}
                className="label bg-signal px-2.5 py-1 text-paper transition-colors hover:bg-paper hover:text-signal"
              >
                скачать
              </button>
            </span>
          </div>

          <div className="max-h-[460px] overflow-y-auto px-3 py-3 font-mono text-[11.5px] leading-[1.55] text-paper/80">
            {shownCode.length ? (
              shownCode.map((l, i) => (
                <div key={i} className="flex gap-3">
                  <span className="num w-8 shrink-0 text-right text-paper/25 select-none">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 break-all whitespace-pre-wrap">{l}</span>
                </div>
              ))
            ) : (
              <p className="label text-paper/40">Ожидание исходника…</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
