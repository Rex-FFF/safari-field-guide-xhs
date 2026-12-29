#!/usr/bin/env node
/**
 * Build script for Safari 博物志 — Xiaohongshu MiniTool (离线 H5 ZIP)
 * Uses ONLY Node stdlib + existing repo TypeScript compiler + system ffmpeg/ffprobe + Python zipfile.
 * Zero new npm dependencies.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { execFile, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const XHS_ROOT = path.dirname(__filename);
const REPO_ROOT = process.env.SAFARI_MP_ROOT
  ? path.resolve(process.env.SAFARI_MP_ROOT)
  : fs.existsSync(path.resolve(XHS_ROOT, '..', 'miniprogram'))
    ? path.resolve(XHS_ROOT, '..')
    : path.resolve(XHS_ROOT, '..', 'SafariFieldGuide');
const MP_ROOT = path.join(REPO_ROOT, 'miniprogram');
const SRC_DIR = path.join(XHS_ROOT, 'src');
const DIST_DIR = path.join(XHS_ROOT, 'dist');
const CACHE_DIR = path.join(XHS_ROOT, '.media-cache');
const ZIP_PATH = path.join(XHS_ROOT, 'safari-field-guide-xhs.zip');

const require = createRequire(import.meta.url);
const ts = require(path.join(REPO_ROOT, 'node_modules', 'typescript'));

const FIRST_SCREEN_FEATURED_IDS = [
  'african-lion',
  'african-savanna-elephant',
  'cheetah',
  'lilac-breasted-roller',
];

const JS_BUNDLE_ORDER = [
  'env.js',
  'store.js',
  'audio.js',
  'poster.js',
  'ui-catalog.js',
  'ui-detail.js',
  'ui-checkin.js',
  'app.js',
];

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function cleanDir(dir) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  ensureDir(dir);
}

function getShard(no) {
  const num = Number(no);
  if (!Number.isFinite(num) || num <= 0) return 1;
  return Math.min(5, Math.max(1, Math.ceil(num / 30)));
}

function execFileAsync(cmd, args) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        reject(new Error(`${cmd} failed: ${err.message}\n${stderr || ''}`));
        return;
      }
      resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
  });
}

async function runPool(items, concurrency, worker) {
  let nextIndex = 0;
  const results = new Array(items.length);
  const runners = [];
  for (let i = 0; i < Math.min(concurrency, items.length); i += 1) {
    runners.push(
      (async () => {
        while (true) {
          const idx = nextIndex;
          nextIndex += 1;
          if (idx >= items.length) break;
          results[idx] = await worker(items[idx], idx);
        }
      })()
    );
  }
  await Promise.all(runners);
  return results;
}

function loadTsModule(tsFilePath) {
  const source = fs.readFileSync(tsFilePath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    fileName: tsFilePath,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2017,
      esModuleInterop: true,
    },
  });
  const mod = { exports: {} };
  const fakeRequire = (spec) => {
    if (spec.includes('types/domain')) return {};
    throw new Error(`Unexpected runtime import "${spec}" in ${tsFilePath}`);
  };
  const wrapper = `(function(exports, require, module, __filename, __dirname) {\n${transpiled.outputText}\n});`;
  const fn = vm.runInThisContext(wrapper, { filename: tsFilePath });
  fn(mod.exports, fakeRequire, mod, tsFilePath, path.dirname(tsFilePath));
  return mod.exports;
}

function buildDataPayload() {
  const partFiles = [
    'part_01_carnivores_mega.ts',
    'part_02_antelopes.ts',
    'part_03_primates_reptiles.ts',
    'part_04_birds_a.ts',
    'part_05_birds_b.ts',
  ];

  const rawSpecies = [];
  for (const name of partFiles) {
    const mod = loadTsModule(path.join(MP_ROOT, 'data', name));
    const exportKey = Object.keys(mod).find((k) => k.startsWith('SPECIES_PART_'));
    if (!exportKey || !Array.isArray(mod[exportKey])) {
      throw new Error(`Missing SPECIES_PART_* export in ${name}`);
    }
    rawSpecies.push(...mod[exportKey]);
  }

  rawSpecies.sort((a, b) => Number(a.no) - Number(b.no));
  if (rawSpecies.length !== 150) {
    throw new Error(`Expected exactly 150 species, got ${rawSpecies.length}`);
  }

  const seenIds = new Set();
  const seenNos = new Set();
  for (const sp of rawSpecies) {
    if (seenIds.has(sp.id)) throw new Error(`Duplicate species id: ${sp.id}`);
    if (seenNos.has(sp.no)) throw new Error(`Duplicate species no: ${sp.no}`);
    seenIds.add(sp.id);
    seenNos.add(sp.no);
  }

  const safariConst = loadTsModule(path.join(MP_ROOT, 'constants', 'safari.ts'));
  const parksConst = loadTsModule(path.join(MP_ROOT, 'constants', 'parks.ts'));
  const lookalikesConst = loadTsModule(path.join(MP_ROOT, 'constants', 'lookalikes.ts'));

  const featuredSet = new Set(FIRST_SCREEN_FEATURED_IDS);

  const species = rawSpecies.map((sp) => {
    const q = [
      sp.zh_name,
      sp.en_name,
      sp.latin_name,
      sp.sw_name,
      sp.sw_alt || '',
      sp.guide_slang || '',
      sp.no,
    ]
      .join(' ')
      .toLowerCase();

    const entry = {
      id: sp.id,
      no: sp.no,
      zh_name: sp.zh_name,
      en_name: sp.en_name,
      latin_name: sp.latin_name,
      sw_name: sp.sw_name,
      sw_phonetic: sp.sw_phonetic,
      sw_alt: sp.sw_alt || '',
      guide_slang: sp.guide_slang || '',
      emblem: sp.emblem || '🐾',
      card_tint: sp.card_tint || '#3D5A45',
      iucn_code: sp.iucn_code,
      iucn_summary: sp.iucn_summary,
      taxonomy_group: sp.taxonomy_group,
      is_sensitive_poaching: !!sp.is_sensitive_poaching,
      collections: sp.collections || [],
      parks: sp.parks || [],
      size_metrics: sp.size_metrics,
      active_period: sp.active_period,
      story_text: sp.story_text,
      id_tips: sp.id_tips,
      safety_note: sp.safety_note,
      thumb: featuredSet.has(sp.id)
        ? `./critical/thumbs/${sp.id}.webp`
        : `./assets/thumbs/${sp.id}.webp`,
      hero: `./assets/heroes/${sp.id}.webp`,
      audio_en: `./assets/audio/${sp.id}_en.mp3`,
      audio_sw: `./assets/audio/${sp.id}_sw.mp3`,
      _q: q,
    };
    return entry;
  });

  const { eastParks, southParks } = parksConst.buildParkDirectory(rawSpecies);
  const lookalikeGroups = lookalikesConst.getLookalikeContext
    ? extractLookalikeGroups(path.join(MP_ROOT, 'constants', 'lookalikes.ts'))
    : [];

  return {
    rawSpecies,
    payload: {
      species,
      iucnOrder: safariConst.IUCN_ORDER,
      iucnMeta: safariConst.IUCN_META,
      collections: safariConst.COLLECTION_LIST,
      taxonomies: safariConst.TAXONOMY_FILTERS,
      presetParks: safariConst.PRESET_PARKS,
      eastParks,
      southParks,
      lookalikeGroups,
      bigFiveOrder: [
        'african-lion',
        'african-savanna-elephant',
        'african-leopard',
        'african-buffalo',
        'black-rhinoceros',
      ],
    },
  };
}

function extractLookalikeGroups(filePath) {
  const source = fs.readFileSync(filePath, 'utf8');
  const modSource = source.replace(
    'const LOOKALIKE_GROUPS:',
    'export const LOOKALIKE_GROUPS:'
  );
  const transpiled = ts.transpileModule(modSource, {
    fileName: filePath,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2017,
    },
  });
  const mod = { exports: {} };
  const wrapper = `(function(exports, module) {\n${transpiled.outputText}\n});`;
  const fn = vm.runInThisContext(wrapper, { filename: filePath });
  fn(mod.exports, mod);
  if (!Array.isArray(mod.exports.LOOKALIKE_GROUPS)) {
    throw new Error('Failed to extract LOOKALIKE_GROUPS from lookalikes.ts');
  }
  return mod.exports.LOOKALIKE_GROUPS;
}

function fileCacheKey(srcPath, spec) {
  const st = fs.statSync(srcPath);
  return crypto
    .createHash('md5')
    .update(`${srcPath}|${st.size}|${Math.floor(st.mtimeMs)}|${spec}`)
    .digest('hex')
    .slice(0, 12);
}

async function transcodeImageTask(task) {
  const cachePath = path.join(CACHE_DIR, task.kind, `${task.key}_${task.outName}`);
  ensureDir(path.dirname(cachePath));
  if (!fs.existsSync(cachePath) || fs.statSync(cachePath).size === 0) {
    await execFileAsync('ffmpeg', [
      '-y',
      '-v',
      'error',
      '-i',
      task.src,
      '-vf',
      `scale=${task.w}:${task.h}:flags=lanczos`,
      '-c:v',
      'libwebp',
      '-quality',
      String(task.q),
      '-compression_level',
      '6',
      cachePath,
    ]);
  }
  ensureDir(path.dirname(task.dest));
  fs.copyFileSync(cachePath, task.dest);
  return fs.statSync(task.dest).size;
}

async function probeMp3Duration(filePath) {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=noprint_wrappers=1:nokey=1',
    filePath,
  ]);
  const dur = Number(stdout.trim());
  return Number.isFinite(dur) ? dur : 0;
}

async function transcodeAudioTask(task) {
  const cachePath = path.join(CACHE_DIR, 'audio', `${task.key}_${task.outName}`);
  ensureDir(path.dirname(cachePath));
  if (!fs.existsSync(cachePath) || fs.statSync(cachePath).size < 1024) {
    await execFileAsync('ffmpeg', [
      '-y',
      '-v',
      'error',
      '-i',
      task.src,
      '-af',
      'silenceremove=start_periods=1:start_silence=0.04:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_silence=0.04:start_threshold=-45dB,areverse',
      '-ac',
      '1',
      '-ar',
      '24000',
      '-b:a',
      '24k',
      '-c:a',
      'libmp3lame',
      cachePath,
    ]);
    const dur = await probeMp3Duration(cachePath);
    const sz = fs.statSync(cachePath).size;
    if (sz < 1024 || dur < 0.45) {
      await execFileAsync('ffmpeg', [
        '-y',
        '-v',
        'error',
        '-i',
        task.src,
        '-ac',
        '1',
        '-ar',
        '24000',
        '-b:a',
        '24k',
        '-c:a',
        'libmp3lame',
        cachePath,
      ]);
      const retryDur = await probeMp3Duration(cachePath);
      const retrySz = fs.statSync(cachePath).size;
      if (retrySz < 1024 || retryDur < 0.35) {
        throw new Error(`Audio still invalid after fallback: ${task.outName} (${retrySz}B, ${retryDur}s)`);
      }
    }
  }
  ensureDir(path.dirname(task.dest));
  fs.copyFileSync(cachePath, task.dest);
  return fs.statSync(task.dest).size;
}

async function transcodeAllMedia(rawSpecies) {
  const imageTasks = [];
  const audioTasks = [];

  for (const sp of rawSpecies) {
    const shard = getShard(sp.no);
    const thumbSrc = path.join(MP_ROOT, 'assets', 'images', 'thumbs', `${sp.id}.jpg`);
    const heroSrc = path.join(MP_ROOT, `pkg_sp_${shard}`, 'heroes', `${sp.id}.jpg`);
    if (!fs.existsSync(thumbSrc)) throw new Error(`Missing thumb source: ${thumbSrc}`);
    if (!fs.existsSync(heroSrc)) throw new Error(`Missing hero source: ${heroSrc}`);

    imageTasks.push({
      kind: 'thumbs',
      src: thumbSrc,
      dest: path.join(DIST_DIR, 'assets', 'thumbs', `${sp.id}.webp`),
      outName: `${sp.id}.webp`,
      w: 360,
      h: 202,
      q: 74,
      key: fileCacheKey(thumbSrc, '360x202q74'),
    });

    imageTasks.push({
      kind: 'heroes',
      src: heroSrc,
      dest: path.join(DIST_DIR, 'assets', 'heroes', `${sp.id}.webp`),
      outName: `${sp.id}.webp`,
      w: 720,
      h: 405,
      q: 75,
      key: fileCacheKey(heroSrc, '720x405q75'),
    });

    for (const lang of ['en', 'sw']) {
      const aSrc = path.join(MP_ROOT, `pkg_sp_${shard}`, 'audio', `${sp.id}_${lang}.mp3`);
      if (!fs.existsSync(aSrc)) throw new Error(`Missing audio source: ${aSrc}`);
      audioTasks.push({
        src: aSrc,
        dest: path.join(DIST_DIR, 'assets', 'audio', `${sp.id}_${lang}.mp3`),
        outName: `${sp.id}_${lang}.mp3`,
        key: fileCacheKey(aSrc, '24k_trim_v1'),
      });
    }
  }

  const big5Dir = path.join(MP_ROOT, 'assets', 'images', 'big5');
  const big5Ids = [
    'african-lion',
    'african-savanna-elephant',
    'african-leopard',
    'african-buffalo',
    'black-rhinoceros',
  ];
  for (const id of big5Ids) {
    const src = path.join(big5Dir, `${id}.jpg`);
    if (!fs.existsSync(src)) throw new Error(`Missing big5 source: ${src}`);
    imageTasks.push({
      kind: 'big5',
      src,
      dest: path.join(DIST_DIR, 'critical', 'big5', `${id}.webp`),
      outName: `${id}.webp`,
      w: 240,
      h: 240,
      q: 82,
      key: fileCacheKey(src, '240x240q82'),
    });
  }

  console.log(`Transcoding ${imageTasks.length} WebP images and ${audioTasks.length} MP3 files...`);
  const imgSizes = await runPool(imageTasks, 6, transcodeImageTask);
  const audSizes = await runPool(audioTasks, 6, transcodeAudioTask);

  // Copy 4 first-screen featured thumbs into critical/thumbs/ so static HTML paints immediately
  const critThumbDir = path.join(DIST_DIR, 'critical', 'thumbs');
  ensureDir(critThumbDir);
  for (const id of FIRST_SCREEN_FEATURED_IDS) {
    fs.copyFileSync(
      path.join(DIST_DIR, 'assets', 'thumbs', `${id}.webp`),
      path.join(critThumbDir, `${id}.webp`)
    );
  }

  const imgKB = imgSizes.reduce((s, n) => s + n, 0) / 1024;
  const audKB = audSizes.reduce((s, n) => s + n, 0) / 1024;
  console.log(`Media ready: images=${imgKB.toFixed(1)} KiB, audio=${audKB.toFixed(1)} KiB`);
}

function assembleAppBundle(payload) {
  ensureDir(path.join(DIST_DIR, 'critical'));

  // 1. Data classic script
  const dataJs = `(function (w) {\n  'use strict';\n  w.SAFARI_DATA = ${JSON.stringify(payload)};\n})(window);\n`;
  fs.writeFileSync(path.join(DIST_DIR, 'critical', 'data.js'), dataJs, 'utf8');

  // 2. Concatenate classic app JS in dependency order
  const chunks = [];
  for (const fileName of JS_BUNDLE_ORDER) {
    const srcPath = path.join(SRC_DIR, 'js', fileName);
    if (!fs.existsSync(srcPath)) throw new Error(`Missing source JS: ${srcPath}`);
    chunks.push(`/* === ${fileName} === */\n` + fs.readFileSync(srcPath, 'utf8'));
  }
  fs.writeFileSync(path.join(DIST_DIR, 'critical', 'app.js'), chunks.join('\n\n'), 'utf8');

  // 3. Copy CSS & HTML
  fs.copyFileSync(
    path.join(SRC_DIR, 'styles', 'app.css'),
    path.join(DIST_DIR, 'critical', 'app.css')
  );
  fs.copyFileSync(
    path.join(SRC_DIR, 'index.html'),
    path.join(DIST_DIR, 'index.html')
  );
}

function checkEs2017Ast(filePath) {
  const code = fs.readFileSync(filePath, 'utf8');
  const sf = ts.createSourceFile(filePath, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const errors = [];

  if (sf.parseDiagnostics && sf.parseDiagnostics.length > 0) {
    for (const d of sf.parseDiagnostics) {
      const msg = ts.flattenDiagnosticMessageText(d.messageText, '\n');
      errors.push(`Syntax error: ${msg}`);
    }
  }

  const forbiddenKinds = new Map([
    [ts.SyntaxKind.ImportDeclaration, 'ES import declaration'],
    [ts.SyntaxKind.ExportDeclaration, 'ES export declaration'],
    [ts.SyntaxKind.ExportAssignment, 'ES export assignment'],
    [ts.SyntaxKind.MetaProperty, 'meta property (import.meta / new.target)'],
    [ts.SyntaxKind.QuestionDotToken, 'optional chaining (?.)'],
    [ts.SyntaxKind.QuestionQuestionToken, 'nullish coalescing (??)'],
    [ts.SyntaxKind.QuestionQuestionEqualsToken, 'logical nullish assign (??=)'],
    [ts.SyntaxKind.BarBarEqualsToken, 'logical or assign (||=)'],
    [ts.SyntaxKind.AmpersandAmpersandEqualsToken, 'logical and assign (&&=)'],
    [ts.SyntaxKind.SpreadAssignment, 'object spread ({...x})'],
    [ts.SyntaxKind.PrivateIdentifier, 'private class field (#x)'],
    [ts.SyntaxKind.ClassStaticBlockDeclaration, 'class static block'],
    [ts.SyntaxKind.BigIntLiteral, 'BigInt literal'],
  ]);

  function visit(node) {
    if (forbiddenKinds.has(node.kind)) {
      const pos = sf.getLineAndCharacterOfPosition(node.getStart(sf));
      errors.push(`${path.basename(filePath)}:${pos.line + 1}:${pos.character + 1} forbidden ES2018+/module syntax: ${forbiddenKinds.get(node.kind)}`);
    }
    if (node.kind === ts.SyntaxKind.ObjectBindingPattern) {
      for (const el of node.elements) {
        if (el.dotDotDotToken) {
          const pos = sf.getLineAndCharacterOfPosition(el.getStart(sf));
          errors.push(`${path.basename(filePath)}:${pos.line + 1}:${pos.character + 1} forbidden object rest destructuring`);
        }
      }
    }
    if (node.kind === ts.SyntaxKind.CatchClause && !node.variableDeclaration) {
      const pos = sf.getLineAndCharacterOfPosition(node.getStart(sf));
      errors.push(`${path.basename(filePath)}:${pos.line + 1}:${pos.character + 1} optional catch binding requires ES2019`);
    }
    if (node.kind === ts.SyntaxKind.CallExpression && node.expression && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const pos = sf.getLineAndCharacterOfPosition(node.getStart(sf));
      errors.push(`${path.basename(filePath)}:${pos.line + 1}:${pos.character + 1} dynamic import() forbidden`);
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);

  const postEs2017RuntimePatterns = [
    { re: /\.replaceAll\s*\(/, label: 'String.prototype.replaceAll' },
    { re: /\.at\s*\(/, label: '.at()' },
    { re: /\bObject\.hasOwn\s*\(/, label: 'Object.hasOwn' },
    { re: /\bObject\.fromEntries\s*\(/, label: 'Object.fromEntries' },
    { re: /\bstructuredClone\s*\(/, label: 'structuredClone' },
  ];
  for (const p of postEs2017RuntimePatterns) {
    if (p.re.test(code)) {
      errors.push(`${path.basename(filePath)} uses post-ES2017 runtime API: ${p.label}`);
    }
  }
  return errors;
}

function runComplianceGates(payload) {
  const errors = [];

  // 1. ES2017 AST checks
  for (const rel of ['critical/app.js', 'critical/data.js']) {
    errors.push(...checkEs2017Ast(path.join(DIST_DIR, rel)));
  }

  // 2. HTML CSP checks
  const html = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');
  const scriptBlocks = html.match(/<script\b[^>]*>([\s\S]*?)<\/script>/gi) || [];
  for (const block of scriptBlocks) {
    const inner = block.replace(/^<script\b[^>]*>/i, '').replace(/<\/script>$/i, '');
    if (inner.trim().length > 0) {
      errors.push('index.html contains inline <script> body');
    }
  }
  if (/type\s*=\s*["']module["']/i.test(html)) {
    errors.push('index.html contains type="module"');
  }
  if (/\son[a-z]+\s*=/i.test(html)) {
    errors.push('index.html contains inline event handler attribute (on*=)');
  }
  if (/<base\b/i.test(html)) errors.push('index.html contains <base>');
  if (/<iframe\b|<object\b/i.test(html)) errors.push('index.html contains <iframe> or <object>');
  if (/http-equiv\s*=\s*["']Content-Security-Policy["']/i.test(html)) {
    errors.push('index.html contains custom CSP <meta>');
  }
  if (/https?:\/\//i.test(html)) {
    errors.push('index.html contains external http(s):// URL');
  }

  // 3. Forbidden Web API / capability scan across JS + HTML + CSS
  const scanFiles = ['index.html', 'critical/app.css', 'critical/app.js', 'critical/data.js'];
  const forbiddenPatterns = [
    { re: /\bfetch\s*\(/, label: 'fetch()' },
    { re: /\bXMLHttpRequest\b/, label: 'XMLHttpRequest' },
    { re: /\bWebSocket\b/, label: 'WebSocket' },
    { re: /\bEventSource\b/, label: 'EventSource' },
    { re: /\bRTCPeerConnection\b/, label: 'RTCPeerConnection' },
    { re: /\blocalStorage\b/, label: 'localStorage' },
    { re: /\bsessionStorage\b/, label: 'sessionStorage' },
    { re: /\bindexedDB\b/, label: 'indexedDB' },
    { re: /\bdocument\.cookie\b/, label: 'document.cookie' },
    { re: /\bnavigator\.geolocation\b/, label: 'navigator.geolocation' },
    { re: /\bnavigator\.clipboard\b/, label: 'navigator.clipboard' },
    { re: /\bexecCommand\s*\(/, label: 'document.execCommand' },
    { re: /\bnavigator\.bluetooth\b/, label: 'navigator.bluetooth' },
    { re: /\bnavigator\.usb\b/, label: 'navigator.usb' },
    { re: /\bnavigator\.hid\b/, label: 'navigator.hid' },
    { re: /\bnavigator\.serial\b/, label: 'navigator.serial' },
    { re: /\bnavigator\.getBattery\b/, label: 'navigator.getBattery' },
    { re: /\bnavigator\.connection\b/, label: 'navigator.connection' },
    { re: /\bnavigator\.credentials\b/, label: 'navigator.credentials' },
    { re: /\bnavigator\.locks\b/, label: 'navigator.locks' },
    { re: /\benumerateDevices\b/, label: 'enumerateDevices' },
    { re: /\bgetDisplayMedia\b/, label: 'getDisplayMedia' },
    { re: /\brequestFullscreen\b/, label: 'requestFullscreen' },
    { re: /\bserviceWorker\b/, label: 'serviceWorker' },
    { re: /\bnew\s+(?:Shared)?Worker\s*\(/, label: 'Worker' },
    { re: /\bwindow\.open\s*\(/, label: 'window.open' },
    { re: /\bwindow\.prompt\s*\(/, label: 'window.prompt' },
    { re: /\beval\s*\(/, label: 'eval()' },
    { re: /\bnew\s+Function\s*\(/, label: 'new Function()' },
    { re: /\bWebAssembly\b/, label: 'WebAssembly' },
    { re: /javascript\s*:/i, label: 'javascript: URI' },
    { re: /target\s*=\s*["']_blank["']/i, label: 'target="_blank"' },
    { re: /\bdownload\s*=\s*["']/i, label: 'download attribute' },
  ];

  for (const rel of scanFiles) {
    const content = fs.readFileSync(path.join(DIST_DIR, rel), 'utf8');
    // Check base64 strings > 100 KiB
    const b64Matches = content.match(/data:[^;]+;base64,[A-Za-z0-9+/=]{1000,}/g) || [];
    for (const m of b64Matches) {
      if (m.length > 100 * 1024) {
        errors.push(`${rel} contains oversized inline Base64 (${m.length} chars)`);
      }
    }
    const stripped = content.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
    for (const fp of forbiddenPatterns) {
      if (fp.re.test(stripped)) {
        errors.push(`${rel} contains forbidden capability: ${fp.label}`);
      }
    }
  }

  // 4. Chrome 61 CSS compatibility scan
  const cssInlineMatch = html.match(/<style\b[^>]*>([\s\S]*?)<\/style>/gi) || [];
  const cssFiles = [
    { name: 'index.html<style>', text: cssInlineMatch.join('\n') },
    { name: 'critical/app.css', text: fs.readFileSync(path.join(DIST_DIR, 'critical/app.css'), 'utf8') },
  ];
  const badCss = [
    { re: /(?:^|[;{\s])inset\s*:/i, label: 'inset shorthand' },
    { re: /(?:^|[;{\s])(?:margin|padding)-(?:inline|block)/i, label: 'logical margin/padding' },
    { re: /(?:^|[;{\s])aspect-ratio\s*:/i, label: 'aspect-ratio' },
    { re: /(?:^|[;{\s])(?:row-|column-)?gap\s*:/i, label: 'flex/css gap (use margin baseline or grid-gap)' },
    { re: /\b(?:clamp|min|max)\s*\(/i, label: 'CSS math clamp()/min()/max()' },
    { re: /\b\d+(?:\.\d+)?(?:dvh|svh|lvh)\b/i, label: 'dynamic viewport unit (dvh/svh/lvh)' },
    { re: /:has\s*\(/i, label: ':has() selector' },
    { re: /@container\b/i, label: '@container query' },
    { re: /@layer\b/i, label: '@layer rule' },
    { re: /\b(?:color-mix|oklch|oklab)\s*\(/i, label: 'modern color function' },
    { re: /overflow\s*:\s*clip\b/i, label: 'overflow: clip' },
  ];
  for (const cf of cssFiles) {
    const cleanCss = cf.text.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const rule of badCss) {
      if (rule.re.test(cleanCss)) {
        errors.push(`${cf.name} uses non-Chrome-61 CSS: ${rule.label}`);
      }
    }
    if (/url\s*\(\s*["']?https?:\/\//i.test(cleanCss)) {
      errors.push(`${cf.name} contains external url(http...)`);
    }
  }

  // 5. Resource integrity check (every referenced ./assets/* and ./critical/* exists in dist/)
  const checkRelPath = (rel, context) => {
    const clean = rel.replace(/^\.\//, '');
    const full = path.join(DIST_DIR, clean);
    if (!fs.existsSync(full) || fs.statSync(full).size === 0) {
      errors.push(`Missing or empty asset referenced by ${context}: ${rel}`);
    }
  };
  const htmlRefs = html.match(/\.\//g) ? (html.match(/\.\/(?:critical|assets)\/[A-Za-z0-9._\-\/]+/g) || []) : [];
  for (const r of htmlRefs) checkRelPath(r, 'index.html');
  for (const sp of payload.species) {
    checkRelPath(sp.thumb, `data.js(${sp.id}.thumb)`);
    checkRelPath(sp.hero, `data.js(${sp.id}.hero)`);
    checkRelPath(sp.audio_en, `data.js(${sp.id}.audio_en)`);
    checkRelPath(sp.audio_sw, `data.js(${sp.id}.audio_sw)`);
  }
  for (const b5 of payload.bigFiveOrder) {
    checkRelPath(`./critical/big5/${b5}.webp`, `big5(${b5})`);
  }

  if (errors.length > 0) {
    console.error('\nCOMPLIANCE GATE FAILED:');
    for (const e of errors) console.error('  - ' + e);
    throw new Error(`${errors.length} compliance error(s)`);
  }
  console.log('Compliance gates PASSED (ES2017 AST, CSP, forbidden APIs, Chrome 61 CSS, resource integrity).');
}

function createZipArchive() {
  if (fs.existsSync(ZIP_PATH)) {
    fs.rmSync(ZIP_PATH, { force: true });
  }
  const pyCode = [
    'import os, sys, zipfile',
    'dist_dir = sys.argv[1]',
    'zip_path = sys.argv[2]',
    'with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:',
    '    for root, dirs, files in os.walk(dist_dir):',
    '        dirs.sort()',
    '        files.sort()',
    '        for f in files:',
    '            if f in (".DS_Store", "Thumbs.db") or f.endswith(".map"):',
    '                continue',
    '            full = os.path.join(root, f)',
    '            arc = os.path.relpath(full, dist_dir).replace(os.sep, "/")',
    '            zf.write(full, arc)',
    'with zipfile.ZipFile(zip_path, "r") as zf:',
    '    names = zf.namelist()',
    '    assert "index.html" in names, "index.html missing at zip root!"',
    '    assert len(names) == len(set(names)), "duplicate zip entries!"',
    '    unzipped = sum(i.file_size for i in zf.infolist())',
    '    print(f"ZIP_OK files={len(names)} unzipped={unzipped}")',
  ].join('\n');

  const res = spawnSync('python', ['-c', pyCode, DIST_DIR, ZIP_PATH], { encoding: 'utf8' });
  if (res.status !== 0) {
    throw new Error(`Python zip failed: ${res.stderr || res.stdout}`);
  }
  console.log(res.stdout.trim());

  const buf = fs.readFileSync(ZIP_PATH);
  const md5 = crypto.createHash('md5').update(buf).digest('hex');
  const mib = buf.length / (1024 * 1024);
  console.log(`ZIP: ${ZIP_PATH}`);
  console.log(`ZIP_SIZE: ${buf.length} bytes (${mib.toFixed(2)} MiB), MD5=${md5}`);
  if (buf.length > 10 * 1024 * 1024) {
    throw new Error(`ZIP exceeds 10 MiB hard limit (${mib.toFixed(2)} MiB)`);
  }
}

async function main() {
  const startMs = Date.now();
  cleanDir(DIST_DIR);
  ensureDir(CACHE_DIR);

  const { rawSpecies, payload } = buildDataPayload();
  await transcodeAllMedia(rawSpecies);
  assembleAppBundle(payload);
  runComplianceGates(payload);
  createZipArchive();

  console.log(`Build completed in ${((Date.now() - startMs) / 1000).toFixed(1)}s.`);
}

main().catch((err) => {
  console.error('BUILD FAILED:', err.message || err);
  process.exit(1);
});
