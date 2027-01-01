import type { ReactNode } from "react";

const DEPLOY_YAML = `name: Сборка и публикация dist

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run build
      - uses: actions/upload-artifact@v4
        with:
          name: dist
          path: dist
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: \${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4`;

const TREE = `корень репозитория (или ветки deploy)
├── index.html            ← главная страница
├── sw.js                 ← офлайн-кэш
├── manifest.webmanifest  ← PWA-манифест
├── .nojekyll             ← отключает Jekyll
└── icons/
    ├── icon.svg
    └── icon.png`;

function Code({ children }: { children: ReactNode }) {
  return (
    <code className="num bg-paper-2 px-1 py-0.5 text-[11.5px] text-signal">{children}</code>
  );
}

function Step({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-4 border-b border-ink/20 py-4 last:border-b-0">
      <span className="num grid h-8 w-8 shrink-0 place-items-center border border-ink text-[13px] font-medium">
        {n}
      </span>
      <div className="min-w-0">
        <h4 className="font-display text-[15px] leading-tight font-bold tracking-[-0.01em] uppercase">
          {title}
        </h4>
        <div className="mt-2 font-mono text-[12px] leading-[1.75] text-ink/70">{children}</div>
      </div>
    </li>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="label w-16 shrink-0 text-ink/45">{label}</span>
      <span className="num flex min-w-0 flex-1 items-center justify-between gap-2 border border-ink/40 bg-paper px-2.5 py-1.5 text-[12px]">
        <span className="truncate">{value}</span>
        <span className="text-ink/35" aria-hidden="true">
          ▾
        </span>
      </span>
    </div>
  );
}

function Problem({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="bg-paper p-4">
      <div className="flex items-start gap-2">
        <span className="num mt-0.5 shrink-0 text-[13px] text-signal" aria-hidden="true">
          ✕
        </span>
        <div>
          <div className="font-mono text-[12.5px] leading-tight font-semibold tracking-[0.06em] text-ink uppercase">
            {title}
          </div>
          <p className="mt-2 font-mono text-[11.5px] leading-[1.7] text-ink/65">{children}</p>
        </div>
      </div>
    </div>
  );
}

export default function DeployGuide() {
  const yamlLines = DEPLOY_YAML.split("\n");

  return (
    <div className="mt-8">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* ------------------------------------------------------- способ А */}
        <div className="reveal border border-ink lg:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ink bg-ink px-4 py-2.5 text-paper">
            <span className="label">Способ А · через браузер</span>
            <span className="label text-paper/50">без git и терминала</span>
          </div>

          <div className="px-4">
            <Step n="0" title="Добыть папку dist">
              <p>
                <Code>dist/</Code> — это и есть готовый сайт. Её нужно получить один раз, дальше
                только браузер.
              </p>
              <ul className="mt-2.5 space-y-2">
                <li className="border-l-2 border-signal pl-3">
                  <b className="text-ink">У себя на компьютере:</b> в папке проекта выполнить{" "}
                  <Code>npm install</Code>, затем <Code>npm run build</Code>. Это единственная
                  команда во всей процедуре.
                </li>
                <li className="border-l-2 border-blueprint pl-3">
                  <b className="text-ink">Без своей машины:</b> залейте исходники (см. способ Б) и
                  скачайте готовую сборку во вкладке <b className="text-ink">Actions</b> →
                  последний запуск → <b className="text-ink">Artifacts</b> →{" "}
                  <Code>dist</Code> → Download ZIP.
                </li>
              </ul>
              <p className="mt-2.5 text-ink/60">
                В проводнике должно получиться именно так:
              </p>
              <pre className="mt-2 overflow-x-auto border border-ink/25 bg-paper-2 p-3 text-[11.5px] leading-[1.6] whitespace-pre">
                {TREE}
              </pre>
              <p className="mt-2 text-ink/60">
                macOS прячет точечные файлы: <Code>Cmd + Shift + .</Code>. Windows: «Просмотр» →
                «Показать» → «Скрытые элементы».
              </p>
            </Step>

            <Step n="1" title="Создать репозиторий">
              <p>
                На <b className="text-ink">github.com</b> справа сверху нажать <b>+</b> →{" "}
                <b className="text-ink">New repository</b>. Имя, например <Code>kontur</Code>,
                тип <b className="text-ink">Public</b>, а галки «Add a README file» и «Add
                .gitignore» <b className="text-ink">оставьте снятыми</b> →{" "}
                <b className="text-ink">Create repository</b>.
              </p>
            </Step>

            <Step n="2" title="Загрузить файлы">
              <p>
                Откроется страница быстрой настройки — нажмите ссылку{" "}
                <b className="text-ink">uploading an file</b>. Либо штатно:{" "}
                <b className="text-ink">Add file → Upload files</b>.
              </p>
              <p className="mt-2">
                Перетащите в зону <b className="text-ink">содержимое папки dist</b> — файлы{" "}
                <Code>index.html</Code>, <Code>sw.js</Code>, <Code>manifest.webmanifest</Code>,{" "}
                <Code>.nojekyll</Code> и саму папку <Code>icons</Code>. Сама папка{" "}
                <Code>dist</Code> в репозиторий <b className="text-ink">не попадает</b>.
              </p>
              <p className="mt-2">
                Внизу, в поле <b className="text-ink">Commit changes</b>: сообщение любое
                (например <Code>deploy dist</Code>).
              </p>
              <p className="mt-2">
                Если в репозитории уже лежат исходники, выберите{" "}
                <b className="text-ink">Create a new branch for this commit and start a pull request</b>,
                назовите ветку <Code>deploy</Code> → <b className="text-ink">Propose changes</b> →{" "}
                <b className="text-ink">Create pull request</b> →{" "}
                <b className="text-ink">Merge pull request</b> → <b>Confirm merge</b>.
              </p>
            </Step>

            <Step n="3" title="Включить Pages">
              <p>
                Верхняя панель репозитория → <b className="text-ink">Settings</b> → слева внизу{" "}
                <b className="text-ink">Pages</b> → блок <b>Build and deployment</b>.
              </p>
              <div className="mt-3 max-w-sm border border-ink/50 bg-paper-2 p-3">
                <div className="label mb-3 text-ink/45">Settings → Pages</div>
                <div className="space-y-2.5">
                  <Field label="Source" value="Deploy from a branch" />
                  <Field label="Branch" value="main" />
                  <Field label="Folder" value="/ (root)" />
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <span className="label border border-ink bg-signal px-3 py-1.5 text-paper">
                    Save
                  </span>
                  <span className="label text-ink/45">если загружали в ветку — выберите её</span>
                </div>
              </div>
            </Step>

            <Step n="4" title="Дождаться и открыть">
              <p>
                Через 1–2 минуты сверху появится ссылка{" "}
                <b className="text-ink break-all">
                  https://логин.github.io/имя-репозитория/
                </b>{" "}
                — она же в шапке раздела Pages. Если репозиторий называется{" "}
                <Code>логин.github.io</Code>, сайт откроется в корне домена.
              </p>
              <p className="mt-2">
                Проверка PWA: открыть адрес → меню браузера → «Установить приложение», затем
                включить авиарежим и обновить страницу — она должна открыться.
              </p>
            </Step>
          </div>
        </div>

        {/* ------------------------------------------------------- способ Б */}
        <div className="reveal lg:col-span-5">
          <div>
            <div className="border border-ink">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ink bg-signal px-4 py-2.5 text-paper">
                <span className="label">Способ Б · сборка на GitHub</span>
                <span className="label text-paper/70">Actions → dist</span>
              </div>

              <div className="px-4 pb-4">
                <Step n="1" title="Залить исходники в main">
                  <p>
                    Через тот же <b className="text-ink">Add file → Upload files</b> кладём
                    содержимое проекта целиком: <Code>package.json</Code>,{" "}
                    <Code>package-lock.json</Code>, <Code>vite.config.ts</Code>,{" "}
                    <Code>tsconfig.json</Code>, <Code>index.html</Code>, <Code>README.md</Code>,
                    папки <Code>src</Code>, <Code>public</Code> и{" "}
                    <Code>.github/workflows</Code>.
                  </p>
                </Step>
                <Step n="2" title="Workflow уже внутри">
                  <p>
                    Файл <Code>.github/workflows/deploy.yml</Code> из этого проекта делать
                    ничего не нужно — он сам собирает проект на серверах GitHub.
                  </p>
                </Step>
                <Step n="3" title="Pages → GitHub Actions">
                  <p>
                    <b className="text-ink">Settings → Pages → Source</b> → выбрать{" "}
                    <b className="text-ink">GitHub Actions</b>.
                  </p>
                </Step>
                <Step n="4" title="Каждый push пересобирает сайт">
                  <p>
                    <Code>npm ci</Code> → <Code>npm run build</Code> → публикация папки{" "}
                    <Code>dist</Code>. Красный крест во вкладке Actions — откройте лог, почти
                    всегда это упавшая команда сборки.
                  </p>
                </Step>
              </div>
            </div>

            <div className="mt-4 border border-ink bg-plate">
              <div className="flex items-center justify-between gap-2 border-b border-paper/20 px-3 py-2">
                <span className="label text-paper/70">.github/workflows/deploy.yml</span>
                <span className="label text-paper/40">{yamlLines.length} строк</span>
              </div>
              <div className="max-h-[430px] overflow-auto px-3 py-3 font-mono text-[11px] leading-[1.6] text-paper/85">
                {yamlLines.map((l, i) => (
                  <div key={i} className="flex gap-3 whitespace-pre">
                    <span className="num w-6 shrink-0 text-right text-paper/25 select-none">
                      {i + 1}
                    </span>
                    <span className={l.trimStart().startsWith("#") ? "text-paper/40" : ""}>
                      {l || " "}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <p className="label mt-3 leading-[1.7] text-ink/55">
              Хотите файл руками — вкладка Actions → запуск → Artifacts → dist → Download ZIP →
              распаковать и залить по способу А.
            </p>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------- ошибки */}
      <div className="reveal mt-10">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink pb-3">
          <h3 className="font-display text-[clamp(1.3rem,3.4vw,2.2rem)] leading-none font-black tracking-[-0.03em] uppercase">
            Где все <span className="text-signal">ломают</span>
          </h3>
          <p className="label text-ink/55">четыре ошибки, на которые уходит вечера</p>
        </div>

        <div className="mt-px grid gap-px bg-ink/25 sm:grid-cols-2">
          <Problem title="Залили папку dist целиком">
            Получается <Code>репо/dist/index.html</Code> вместо <Code>репо/index.html</Code> —
            белый экран 404. В корне обязан лежать <b>сам</b> <Code>index.html</Code>, то есть
            нужно перетащить <b>внутренности</b> папки, а не её саму.
          </Problem>
          <Problem title="Не та ветка или папка">
            Pages отдаёт ровно одну ветку и одну папку. Проверьте выпадашку в Settings → Pages:
            ветка <Code>main</Code> (или <Code>deploy</Code>) и папка{" "}
            <Code>/ (root)</Code>, а не <Code>/docs</Code>.
          </Problem>
          <Problem title="Сайт есть, но старый">
            Service worker держит прежнюю версию. Обновите страницу с принудительной перезагрузкой
            (Ctrl+F5) либо увеличьте версию кэша в <Code>sw.js</Code>:{" "}
            <Code>kontur-v1</Code> → <Code>kontur-v2</Code>.
          </Problem>
          <Problem title="Прошло 10 минут, ссылки нет">
            Посмотрите вкладку <b>Actions</b> — идёт сборка? Или в Pages ветка открепилась после
            переименования. Страница Pages обновляется не мгновенно: 1–2 минуты после коммита.
          </Problem>
        </div>
      </div>
    </div>
  );
}
