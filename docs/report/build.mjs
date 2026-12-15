// 보고서 Markdown(01~05) → HTML → PDF
//
// 사용법 (프로젝트 폴더에서):
//   node docs/report/build.mjs
// 표지에 이름·학번을 넣으려면 (저장소에는 남기지 않음):
//   REPORT_NAME=홍길동 REPORT_STUDENT_ID=20261234 REPORT_CODE_REF=main node docs/report/build.mjs
//
// - Markdown 변환: marked (npx로 그때그때 받음, 프로젝트 의존성에 넣지 않음)
// - 그림(mermaid): 브라우저에서 모두 렌더링한 뒤 SVG 이미지로 HTML에 포함
// - PDF: Edge 또는 Chrome의 headless 인쇄
// 결과: docs/report/out/report.html, docs/report/out/report.pdf (git 제외)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(dir, 'out');
fs.mkdirSync(out, { recursive: true });

const parts = fs.readdirSync(dir).filter((f) => /^\d\d-.*\.md$/.test(f)).sort();
const markdown = parts.map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n\n');
const mdFile = path.join(out, 'report.md');
fs.writeFileSync(mdFile, markdown);

const htmlBody = path.join(out, 'body.html');
execFileSync('npx', ['-y', 'marked@15', '--gfm', '-i', mdFile, '-o', htmlBody], { stdio: 'inherit', shell: true });
let body = fs.readFileSync(htmlBody, 'utf8');

// 그림 경로: Markdown은 docs/report/ 기준, HTML은 out/ 안에 있음
body = body.replaceAll('src="img/', 'src="../img/');

// mermaid 코드 블록 → 그림 자리
body = body.replace(/<pre><code class="language-mermaid">([\s\S]*?)<\/code><\/pre>/g, (_, code) => `<div class="mermaid">${code}</div>`);

// 제목에 번호 id를 붙이고 목차를 만듦
const toc = [];
let n = 0;
body = body.replace(/<h([12])>(.*?)<\/h\1>/g, (_, level, text) => {
  const id = `s${++n}`;
  toc.push({ level: Number(level), text, id });
  return `<h${level} id="${id}">${text}</h${level}>`;
});
const tocHtml = toc.map((t) => `<li class="toc-${t.level}"><a href="#${t.id}">${t.text}</a></li>`).join('\n');

const codeRef = process.env.REPORT_CODE_REF || 'HEAD';
const sha = execFileSync('git', ['rev-parse', '--short', '--verify', '--end-of-options', `${codeRef}^{commit}`], { cwd: dir }).toString().trim();
const escapeHtml = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const name = escapeHtml(process.env.REPORT_NAME?.trim() || '이름');
const studentId = escapeHtml(process.env.REPORT_STUDENT_ID?.trim() || '학번');
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short' }).format(new Date());

const mermaidScript = `<script type="module">
  import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';
  mermaid.initialize({ startOnLoad: false, theme: 'neutral', fontFamily: 'Malgun Gothic, sans-serif', htmlLabels: false, flowchart: { useMaxWidth: true, wrappingWidth: 640 }, markdownAutoWrap: false, classDiagram: { useMaxWidth: true } });
  await document.fonts.ready;
  const diagrams = document.querySelectorAll('.mermaid');
  for (let i = 0; i < diagrams.length; i += 1) {
    const container = diagrams[i];
    const { svg } = await mermaid.render('jbnu-report-diagram-' + (i + 1), container.textContent.trim());
    container.innerHTML = svg;
  }
  document.body.dataset.diagramsReady = '1';
</script>`;

const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>JBNU 빈강 — Term Project 보고서</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/wanteddev/wanted-sans@v1.0.3/packages/wanted-sans/fonts/webfonts/variable/split/WantedSansVariable.min.css">
<style>
  @page {
    size: A4; margin: 18mm 16mm 18mm 16mm;
    @bottom-right { content: counter(page); font: 8pt 'Malgun Gothic', sans-serif; color: #666; }
  }
  @page :first { @bottom-right { content: none; } }
  * { box-sizing: border-box; }
  body { font-family: 'Wanted Sans Variable', 'Wanted Sans', 'Malgun Gothic', sans-serif; font-size: 10pt; line-height: 1.6; color: #111; margin: 0; }
  .cover { height: 250mm; display: flex; flex-direction: column; justify-content: center; page-break-after: always; }
  .cover .kicker { font-size: 11pt; color: #555; letter-spacing: .08em; }
  .cover h1 { font-size: 34pt; margin: 6mm 0 2mm; border: 0; padding: 0; page-break-before: avoid; }
  .cover .sub { font-size: 14pt; color: #333; margin-bottom: 18mm; }
  .cover table { width: auto; font-size: 11pt; }
  .cover td { border: 0; padding: 1.5mm 8mm 1.5mm 0; }
  .cover td:first-child { color: #666; }
  .toc { page-break-after: always; }
  .toc ol { list-style: none; padding: 0; }
  .toc li.toc-1 { font-weight: 700; margin-top: 3mm; }
  .toc li.toc-2 { padding-left: 6mm; color: #333; }
  .toc a { color: inherit; text-decoration: none; }
  h1 { font-size: 18pt; border-bottom: 2px solid #111; padding-bottom: 2mm; margin: 0 0 5mm; page-break-before: always; }
  h2 { font-size: 13pt; margin: 8mm 0 3mm; page-break-after: avoid; }
  h3 { font-size: 11pt; margin: 6mm 0 2mm; page-break-after: avoid; }
  p, li { orphans: 3; widows: 3; }
  table { border-collapse: collapse; width: 100%; margin: 3mm 0; font-size: 8.8pt; page-break-inside: auto; }
  tr { page-break-inside: avoid; }
  th, td { border: 1px solid #bbb; padding: 1.4mm 2mm; vertical-align: top; text-align: left; }
  th { background: #f1f1f1; }
  code { font-family: 'D2Coding', Consolas, monospace; font-size: 8.6pt; background: #f4f4f4; padding: 0 1mm; border-radius: 2px; }
  pre { background: #f6f6f6; border: 1px solid #ddd; border-radius: 3px; padding: 3mm; overflow: hidden; white-space: pre-wrap; word-break: break-all; page-break-inside: avoid; }
  pre code { background: none; padding: 0; font-size: 8pt; line-height: 1.45; }
  .mermaid { text-align: center; margin: 4mm 0; page-break-inside: avoid; }
  .mermaid img { max-width: 100%; height: auto; }
  hr { border: 0; border-top: 1px dashed #ccc; margin: 7mm 0; }
  blockquote { margin: 3mm 0; padding: 1mm 4mm; border-left: 3px solid #999; color: #444; }
  a { color: #111; }
  figure { margin: 5mm 0; text-align: center; page-break-inside: avoid; }
  figure img { max-width: 100%; max-height: 105mm; border: 1px solid #ccc; border-radius: 3px; }
  figure.narrow img { max-height: 150mm; }
  figcaption { font-size: 8.6pt; color: #444; margin-top: 2mm; text-align: left; }
</style>
</head>
<body>
<section class="cover">
  <div class="kicker">TERM PROJECT · 자유주제 웹서비스 구현 및 배포</div>
  <h1>JBNU 빈강</h1>
  <div class="sub">전북대 빈 강의실 안내 웹서비스 — 결과 보고서</div>
  <table>
    <tr><td>이름</td><td><!-- REPORT_NAME --></td></tr>
    <tr><td>학번</td><td><!-- REPORT_STUDENT_ID --></td></tr>
    <tr><td>진행</td><td>개인 과제</td></tr>
    <tr><td>배포 주소</td><td>http://s.jedutools.io:23095</td></tr>
    <tr><td>저장소</td><td>https://github.com/kotach-seong/last_chopro</td></tr>
    <tr><td>구현 기준 커밋</td><td>${sha}</td></tr>
    <tr><td>작성일</td><td>${today}</td></tr>
  </table>
</section>
<nav class="toc"><h2>목차</h2><ol>${tocHtml}</ol></nav>
<main>${body}</main>
<!-- REPORT_DIAGRAM_SCRIPT -->
</body>
</html>`;

const htmlFile = path.join(out, 'report.html');
fs.rmSync(htmlBody);

const browsers = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
];
const browser = browsers.find((b) => fs.existsSync(b));
if (!browser) {
  throw new Error('PDF를 생성할 Edge 또는 Chrome을 찾지 못했습니다.');
}
const browserFlags = [
  '--headless=new',
  '--disable-gpu',
  '--run-all-compositor-stages-before-draw',
  `--user-data-dir=${path.join(out, '.browser-profile')}`,
];

// 구조도 렌더링은 표지의 개인정보를 넣기 전에 실행합니다.
const diagramSource = path.join(out, 'diagram-source.html');
fs.writeFileSync(diagramSource, html.replace('<!-- REPORT_DIAGRAM_SCRIPT -->', () => mermaidScript));
const diagramCount = (body.match(/<div class="mermaid">/g) ?? []).length;
let diagramImages;
try {
  const rendered = execFileSync(browser, [
    ...browserFlags, '--virtual-time-budget=30000', '--dump-dom', pathToFileURL(diagramSource).href,
  ], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 60_000 });
  const diagrams = [...rendered.matchAll(/<div class="mermaid"[^>]*>\s*(<svg[\s\S]*?<\/svg>)/g)].map((match) => match[1]);
  if (!rendered.includes('data-diagrams-ready="1"') || diagrams.length !== diagramCount) {
    throw new Error(`구조도 렌더링 실패 (${diagrams.length}/${diagramCount})`);
  }
  diagramImages = diagrams.map((svg, i) => {
    const viewBox = svg.match(/viewBox="[^"]+"/i)?.[0].slice(9, -1).trim().split(/[ ,]+/).map(Number);
    const [, , width, height] = viewBox ?? [];
    if (!(width > 0 && height > 0)) throw new Error(`구조도 ${i + 1}의 크기를 확인하지 못했습니다.`);
    const imageWidth = Math.round(Math.min(670, width, width * 420 / height));
    const opening = svg.slice(0, svg.indexOf('>'));
    const standalone = /\bxmlns=/.test(opening) ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    return `<div class="mermaid"><img width="${imageWidth}" alt="구조도 ${i + 1}" src="data:image/svg+xml;base64,${Buffer.from(standalone).toString('base64')}"></div>`;
  });
} finally {
  fs.rmSync(diagramSource, { force: true });
}

let nextDiagram = 0;
const printable = html
  .replace(/<div class="mermaid">[\s\S]*?<\/div>/g, () => diagramImages[nextDiagram++])
  .replace('<!-- REPORT_DIAGRAM_SCRIPT -->', '')
  .replace('<!-- REPORT_NAME -->', () => name)
  .replace('<!-- REPORT_STUDENT_ID -->', () => studentId);
fs.writeFileSync(htmlFile, printable);

const pdfFile = path.join(out, 'report.pdf');
execFileSync(browser, [
  ...browserFlags,
  '--no-pdf-header-footer',
  '--virtual-time-budget=10000',
  `--print-to-pdf=${pdfFile}`,
  pathToFileURL(htmlFile).href,
], { stdio: 'inherit', timeout: 60_000 });
console.log(`완료: 구조도 ${diagramCount}개, ${pdfFile}`);
