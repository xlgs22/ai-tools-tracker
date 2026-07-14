const fs = require('fs');
const path = require('path');

function detectProject(dirPath) {
  if (!dirPath || !fs.existsSync(dirPath)) {
    return { name: path.basename(dirPath || ''), path: dirPath, description: '', exists: false };
  }

  const name = path.basename(dirPath);
  let description = '';
  let source = '';

  // Collect description from all available sources at top level
  const results = [];

  function tryFile(filename, parser) {
    const fp = path.join(dirPath, filename);
    if (fs.existsSync(fp)) {
      try {
        const desc = parser(fs.readFileSync(fp, 'utf-8'), name);
        if (desc) results.push({ desc, source: filename });
      } catch {}
    }
  }

  // 1. Markdown/doc files
  tryFile('CLAUDE.md', extractFromMarkdown);
  tryFile('README.md', extractFromMarkdown);
  tryFile('AGENTS.md', extractFromMarkdown);
  tryFile('MISSION.md', extractFromMarkdown);
  tryFile('NOTES.md', extractFromMarkdown);
  tryFile('SKILL.md', extractFromMarkdown);

  // 2. Package manifests
  tryFile('package.json', (content) => {
    try { return JSON.parse(content).description || ''; } catch { return ''; }
  });
  tryFile('pubspec.yaml', (content) => {
    const m = content.match(/^description:\s*["']?(.+?)["']?\s*$/m);
    if (m && m[1] && m[1] !== 'A new Flutter project.' && m[1] !== 'A Flutter project.') return m[1];
    return '';
  });
  tryFile('pyproject.toml', (content) => {
    const m = content.match(/description\s*=\s*["'](.+?)["']/);
    return m ? m[1] : '';
  });
  tryFile('Cargo.toml', (content) => {
    const m = content.match(/description\s*=\s*["'](.+?)["']/);
    return m ? m[1] : '';
  });

  // 3. Try Python source files for module docstrings
  if (results.length === 0) {
    try {
      const items = fs.readdirSync(dirPath).filter(f => f.endsWith('.py') && !f.startsWith('_'));
      for (const item of items.slice(0, 3)) {
        const content = fs.readFileSync(path.join(dirPath, item), 'utf-8');
        const m = content.match(/^"""(.*?)"""/s);
        if (m) {
          const doc = m[1].trim().split('\n')[0].trim();
          if (doc.length > 3 && doc.length < 100) {
            results.push({ desc: doc, source: item });
            break;
          }
        }
      }
    } catch {}
  }

  // 4. If still no description, look 1 level deep in subdirectories
  if (results.length === 0) {
    try {
      const subdirs = fs.readdirSync(dirPath, { withFileTypes: true })
        .filter(d => d.isDirectory() && !d.name.startsWith('.') && !d.name.startsWith('_'));
      for (const sub of subdirs.slice(0, 3)) {
        for (const file of ['CLAUDE.md', 'README.md', 'MISSION.md']) {
          const fp = path.join(dirPath, sub.name, file);
          if (fs.existsSync(fp)) {
            try {
              const desc = extractFromMarkdown(fs.readFileSync(fp, 'utf-8'), name);
              if (desc && desc !== name) {
                results.push({ desc, source: `${sub.name}/${file}` });
              }
            } catch {}
          }
        }
        if (results.length > 0) break;
      }
    } catch {}
  }

  // 5. Pick the best description: prefer Chinese text, longer lines, non-name matches
  if (results.length > 0) {
    // Prefer descriptions with Chinese characters
    const chineseResults = results.filter(r => /[一-鿿]/.test(r.desc));
    const pickFrom = chineseResults.length > 0 ? chineseResults : results;
    // Prefer ones that aren't just the directory name
    const goodResults = pickFrom.filter(r => r.desc !== name && r.desc.toLowerCase() !== name.toLowerCase());
    const bestResults = goodResults.length > 0 ? goodResults : pickFrom;
    // Pick the longest (most descriptive)
    bestResults.sort((a, b) => b.desc.length - a.desc.length);
    description = bestResults[0].desc;
    source = bestResults[0].source;
  }

  // 6. If no good description yet, analyze source code for functionality clues
  if (!description || description === name) {
    const codeDesc = analyzeSourceCode(dirPath);
    if (codeDesc) {
      description = codeDesc;
      source = 'code-analysis';
      results.push({ desc: codeDesc, source: 'code-analysis' });
    }
  }

  // 7. Fallback: directory name
  if (!description) {
    description = name;
  }

  // Clean up: strip HTML tags, collapse whitespace
  description = description.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

  // Localize to Chinese: translate English descriptions and pinyin directory names
  description = localizeDescription(description, dirPath, name);

  // Truncate
  if (description.length > 120) {
    description = description.substring(0, 117) + '...';
  }

  const lastActive = getLastActive(dirPath);

  return { name, path: dirPath, description, source, lastActive, exists: true };
}

function getLastActive(dirPath) {
  let bestTime = 0;
  let bestStr = null;

  // 1. Try git last commit time
  try {
    const { execSync } = require('child_process');
    const result = execSync('git log -1 --format=%ci', { cwd: dirPath, timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] });
    const output = result.toString().trim();
    if (output) {
      const gitMs = new Date(output).getTime();
      if (gitMs > bestTime) { bestTime = gitMs; bestStr = output; }
    }
  } catch {}

  // 2. Filesystem newest mtime among top-level entries
  try {
    let maxTime = 0;
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.') && entry.name !== '.git') continue;
      try {
        const stat = fs.statSync(path.join(dirPath, entry.name));
        if (stat.mtimeMs > maxTime) maxTime = stat.mtimeMs;
      } catch {}
    }
    const dirStat = fs.statSync(dirPath);
    if (dirStat.mtimeMs > maxTime) maxTime = dirStat.mtimeMs;

    if (maxTime > bestTime) {
      bestTime = maxTime;
      bestStr = new Date(maxTime).toISOString();
    }
  } catch {}

  return bestStr;
}

// Analyze source code files to infer project functionality when no docs exist
function analyzeSourceCode(dirPath) {
  const signals = []; // { type, text, weight }

  // Boilerplate files to skip (generated scripts, build wrappers)
  const SKIP_FILES = new Set([
    'gradlew', 'gradlew.bat', 'gradlew.cmd', 'mvnw', 'mvnw.cmd',
    'Makefile', 'Dockerfile', 'docker-compose.yml', 'docker-compose.yaml',
  ]);
  const BOILERPLATE_LINES = [
    'GRADLE_EXIT_CONSOLE', 'gradle execute', 'GRADLE_EXECUTE',
    'DEFAULT_JVM_OPTS', 'CLASSWORLDS_LAUNCHER', 'Generated by Apache Maven',
  ];

  function scanFile(filePath, fileName) {
    if (SKIP_FILES.has(fileName)) return;
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const lines = content.split('\n').slice(0, 100);
      const ext = path.extname(fileName).toLowerCase();

      // Check for module-level docstring (Python """...""" or '''...''')
      const docBody = content.replace(/^#!.*\n/m, '').replace(/^#\s*-\*-\s*coding.*\n/m, '');
      const docstringMatch = docBody.match(/^\s*"""\s*([\s\S]*?)\s*"""/) || docBody.match(/^\s*'''([\s\S]*?)'''/);
      if (docstringMatch) {
        const ds = docstringMatch[1].trim().split('\n')[0].trim();
        if (ds.length > 4 && ds.length < 100 && /[一-鿿a-zA-Z]/.test(ds)) {
          signals.push({ type: 'docstring', text: ds, weight: 9 });
        } else if (docstringMatch[1].trim().length > 4 && docstringMatch[1].trim().length < 100) {
          signals.push({ type: 'docstring', text: docstringMatch[1].trim().split('\n')[0].trim(), weight: 9 });
        }
      }

      // .bat/.cmd: extract title and descriptive echo lines
      if (ext === '.bat' || ext === '.cmd') {
        for (const line of lines) {
          const t = line.trim();
          const titleMatch = t.match(/^title\s+(.+)/i);
          if (titleMatch && titleMatch[1].length > 3) {
            signals.push({ type: 'docstring', text: titleMatch[1].trim(), weight: 8 });
            break;
          }
        }
      }

      // Android build.gradle: extract applicationId or rootProject name
      if (fileName === 'settings.gradle.kts' || fileName === 'settings.gradle') {
        const rootMatch = content.match(/rootProject\.name\s*=\s*["'](.+?)["']/);
        if (rootMatch) signals.push({ type: 'config', text: rootMatch[1], weight: 5 });
      }

      for (const line of lines) {
        const t = line.trim();
        if (!t || t.startsWith('#!') || t.startsWith('//')) continue;
        // Skip boilerplate
        if (BOILERPLATE_LINES.some(b => t.includes(b))) continue;

        // Chinese comments (highest signal)
        const chineseComment = t.match(/[#//;]\s*([一-鿿][^#\n]{8,80})/);
        if (chineseComment && !/TODO|FIXME|NOTE|HACK|XXX/i.test(chineseComment[1])) {
          signals.push({ type: 'comment', text: chineseComment[1].trim(), weight: 8 });
        }

        // Batch file REM comments
        if ((ext === '.bat' || ext === '.cmd') && /^rem\s+/i.test(t)) {
          const remText = t.replace(/^rem\s+/i, '').trim();
          if (remText.length > 8) signals.push({ type: 'comment', text: remText, weight: 5 });
        }

        // Python imports hinting at domain
        const pyImport = t.match(/^(?:import|from)\s+(\S+)/);
        if (pyImport) signals.push({ type: 'import', text: pyImport[1], weight: 1 });

        // JS requires hinting at domain
        const jsRequire = t.match(/require\s*\(\s*['"]([^'"]+)['"]\s*\)/);
        if (jsRequire) signals.push({ type: 'import', text: jsRequire[1], weight: 1 });

        // Function/class definitions
        const funcMatch = t.match(/(?:def|class|function|async function)\s+(\w+)/);
        if (funcMatch && funcMatch[1].length > 2 && !/^(main|test|setup|init|run|start|get|set|handle|on[A-Z])/i.test(funcMatch[1])) {
          signals.push({ type: 'function', text: funcMatch[1], weight: 2 });
        }

        // Print/echo statements with Chinese strings
        const printChinese = t.match(/print\s*\(\s*['"]([^'"]*[一-鿿][^'"]*)['"]\s*\)/);
        if (printChinese) signals.push({ type: 'output', text: printChinese[1], weight: 4 });

        // HTML title
        const titleMatch = t.match(/<title>(.*?)<\/title>/i);
        if (titleMatch && titleMatch[1].length > 2) {
          signals.push({ type: 'title', text: titleMatch[1], weight: 6 });
        }

        // Config keys that are descriptive
        const configMatch = t.match(/(?:config|setting|option)['"]?\s*[:=]\s*['"]([^'"]{4,40})['"]/i);
        if (configMatch) signals.push({ type: 'config', text: configMatch[1], weight: 3 });
      }
    } catch {}
  }

  // Domain keyword mapping for imports
  const DOMAIN_MAP = {
    'pdf': 'PDF 文档处理',
    'docx': 'Word 文档处理',
    'openpyxl': 'Excel 表格处理',
    'xlrd': 'Excel 读取',
    'xlsx': 'Excel 处理',
    'reportlab': 'PDF 报表生成',
    'PyPDF2': 'PDF 处理',
    'pdfplumber': 'PDF 提取',
    'fitz': 'PDF 处理',
    'pandas': '数据分析',
    'numpy': '科学计算',
    'matplotlib': '数据可视化',
    'plotly': '交互式图表',
    'flask': 'Web 应用',
    'django': 'Web 后端',
    'fastapi': 'API 服务',
    'express': 'Node.js Web 服务',
    'koa': 'Web 后端',
    'next': 'Next.js 前端应用',
    'react': 'React 前端应用',
    'vue': 'Vue 前端应用',
    'flutter': 'Flutter 移动应用',
    'electron': 'Electron 桌面应用',
    'socket': '实时通信',
    'websocket': '实时通信',
    'mqtt': 'IoT 消息通信',
    'requests': 'HTTP 请求',
    'selenium': '浏览器自动化',
    'playwright': '浏览器自动化',
    'puppeteer': '浏览器自动化',
    'beautifulsoup': '网页抓取',
    'scrapy': '网页爬虫',
    'opencv': '计算机视觉',
    'cv2': '图像处理',
    'pillow': '图像处理',
    'PIL': '图像处理',
    'moviepy': '视频处理',
    'ffmpeg': '视频处理',
    'remotion': '视频生成',
    'whisper': '语音识别',
    'speech': '语音处理',
    'transformers': 'AI/深度学习',
    'torch': 'AI/深度学习',
    'tensorflow': 'AI/深度学习',
    'sklearn': '机器学习',
    'sqlite3': 'SQLite 数据库',
    'pymysql': 'MySQL 数据库',
    'psycopg2': 'PostgreSQL 数据库',
    'pymongo': 'MongoDB 数据库',
    'redis': 'Redis 缓存',
    'docker': '容器化部署',
    'kubernetes': 'K8s 编排',
    'nginx': 'Web 服务器',
    'jwt': '用户认证',
    'oauth': '第三方登录',
    'bcrypt': '密码加密',
    'hashlib': '加密哈希',
    'os': '系统操作',
    'subprocess': '外部命令调用',
    'threading': '多线程',
    'multiprocessing': '多进程',
    'asyncio': '异步编程',
    'celery': '任务队列',
    'rabbitmq': '消息队列',
    'kafka': '消息流',
    'tushare': '股票/金融数据',
    'akshare': 'A 股数据',
    'backtrader': '量化交易回测',
    'vnpy': '量化交易',
    'ccxt': '加密货币交易',
    'smtplib': '邮件发送',
    'email': '邮件处理',
    'twilio': '短信/语音通信',
    'wechat': '微信集成',
    'telegram': 'Telegram Bot',
    'discord': 'Discord Bot',
    'qrcode': '二维码生成',
    'zxing': '条码扫描',
    'barcode': '条码处理',
    'solidworks': 'CAD/SOLIDWORKS 相关',
    'cad': '计算机辅助设计',
    'step': '3D 模型处理',
    'stl': '3D 打印模型',
    'nas': 'NAS 存储管理',
    'smb': '文件共享',
    'ftp': 'FTP 文件传输',
    'pygame': '游戏开发',
    'arcade': '游戏开发',
    'pyaudio': '音频处理',
    'midi': 'MIDI 音乐',
    'tkinter': '桌面 GUI',
    'pyqt': '桌面 GUI',
    'kivy': '跨平台 GUI',
    'bat': '批处理脚本',
    'shell': 'Shell 脚本',
    'bash': 'Bash 脚本',
    'powershell': 'PowerShell 脚本',
    'node': 'Node.js 环境',
  };

  // Collect unique import-based hints
  const importHints = new Set();

  try {
    // Scan all files in top-level directory (limit to 30 files)
    const items = fs.readdirSync(dirPath).filter(f =>
      !f.startsWith('.') && !f.startsWith('_') && !f.startsWith('node_modules')
    ).slice(0, 30);

    for (const item of items) {
      const fp = path.join(dirPath, item);
      try {
        const stat = fs.statSync(fp);
        if (stat.isFile() && stat.size < 500000) {
          scanFile(fp, item);
        }
      } catch {}
    }

    // Scan subdirectories for entry files and platform-specific configs
    const subdirs = items.filter(f => {
      try { return fs.statSync(path.join(dirPath, f)).isDirectory() && !f.startsWith('.'); } catch { return false; }
    }).slice(0, 10);
    for (const sub of subdirs) {
      // Common entry files
      for (const entry of ['main.py', 'app.py', 'index.js', 'server.js', 'main.js', 'run.py', 'manage.py']) {
        scanFile(path.join(dirPath, sub, entry), entry);
      }
      // Android: check build.gradle and strings.xml for app identity
      const manifestPath = path.join(dirPath, sub, 'src', 'main', 'AndroidManifest.xml');
      try {
        if (fs.existsSync(manifestPath)) {
          const manifest = fs.readFileSync(manifestPath, 'utf-8');
          const labelMatch = manifest.match(/android:label\s*=\s*["'](.+?)["']/);
          // Check strings.xml for app_name and descriptive strings
          const stringsPath = path.join(dirPath, sub, 'src', 'main', 'res', 'values', 'strings.xml');
          if (fs.existsSync(stringsPath)) {
            const stringsXml = fs.readFileSync(stringsPath, 'utf-8');
            const appName = stringsXml.match(/<string name="app_name">(.+?)<\/string>/);
            if (appName && appName[1]) {
              signals.push({ type: 'config', text: appName[1], weight: 5 });
            }
            // Find descriptive Chinese strings that explain functionality
            const descStrings = stringsXml.match(/<string name="[^"]*">([^<]*[一-鿿][^<]*)<\/string>/g);
            if (descStrings) {
              for (const ds of descStrings.slice(0, 3)) {
                const text = ds.match(/>([^<]+)</);
                if (text && text[1] && text[1].length > 6) {
                  signals.push({ type: 'comment', text: text[1], weight: 7 });
                }
              }
            }
          }
          const pkgMatch = manifest.match(/package\s*=\s*["'](.+?)["']/);
          if (pkgMatch) signals.push({ type: 'config', text: 'Android 应用: ' + pkgMatch[1], weight: 3 });
        }
      } catch {}
      // Android build.gradle / build.gradle.kts
      for (const gradleFile of ['build.gradle', 'build.gradle.kts']) {
        try {
          const gfPath = path.join(dirPath, sub, gradleFile);
          if (fs.existsSync(gfPath)) {
            const gfContent = fs.readFileSync(gfPath, 'utf-8');
            const appId = gfContent.match(/applicationId\s+["'](.+?)["']/) || gfContent.match(/applicationId\s*=\s*["'](.+?)["']/);
            if (appId && appId[1]) signals.push({ type: 'config', text: 'Android 应用: ' + appId[1], weight: 6 });
          }
        } catch {}
      }
      // Go one level deeper for nested projects
      try {
        const deepSubs = fs.readdirSync(path.join(dirPath, sub), { withFileTypes: true })
          .filter(d => d.isDirectory() && !d.name.startsWith('.') && !d.name.startsWith('_'))
          .slice(0, 3);
        for (const deep of deepSubs) {
          for (const entry of ['main.py', 'app.py', 'index.js', 'server.js', 'CLAUDE.md', 'README.md']) {
            scanFile(path.join(dirPath, sub, deep.name, entry), entry);
          }
        }
      } catch {}
    }

    // Map imports to domain hints
    for (const sig of signals) {
      if (sig.type === 'import') {
        const pkg = sig.text.split('.')[0].split('/')[0].toLowerCase();
        if (DOMAIN_MAP[pkg]) importHints.add(DOMAIN_MAP[pkg]);
      }
    }

    // Build description from signals
    const docstrings = signals.filter(s => s.type === 'docstring').sort((a, b) => b.weight - a.weight);
    const chineseComments = signals.filter(s => s.type === 'comment').sort((a, b) => b.weight - a.weight);
    const configs = signals.filter(s => s.type === 'config').sort((a, b) => b.weight - a.weight);
    const titles = signals.filter(s => s.type === 'title');

    if (docstrings.length > 0) {
      return docstrings[0].text.substring(0, 100);
    }

    // Android app: combine functionality hint with app context
    const androidConfig = configs.find(c => c.text.startsWith('Android 应用'));
    if (androidConfig && chineseComments.length > 0) {
      const funcHint = chineseComments[0].text.replace(/需要|请|确保/g, '').replace(/才能/g, '，').substring(0, 40);
      return 'Android AR 测量应用 — ' + funcHint;
    }

    if (chineseComments.length > 0) {
      return chineseComments[0].text.substring(0, 100);
    }

    if (androidConfig) {
      return androidConfig.text.substring(0, 100);
    }

    if (titles.length > 0) {
      return titles[0].text.substring(0, 100);
    }

    if (importHints.size > 0) {
      const hints = [...importHints].slice(0, 5);
      if (hints.length >= 2) {
        return hints.join('、') + '相关工具';
      }
      return hints[0] + '工具';
    }

    if (outputs.length > 0) {
      return outputs[0].text.substring(0, 100);
    }

    // Fallback: use function names as hint
    const funcNames = signals.filter(s => s.type === 'function').map(s => s.text);
    if (funcNames.length >= 3) {
      const topFuncs = [...new Set(funcNames)].slice(0, 4);
      return '包含 ' + topFuncs.join('、') + ' 等功能模块';
    }

  } catch {}

  return '';
}

// Translate English descriptions and common directory names to Chinese
function localizeDescription(desc, dirPath, dirName) {
  // If already has Chinese, keep it
  if (/[一-鿿]/.test(desc)) return desc;

  // English phrase → Chinese translation map (generic only; no personal projects)
  const TRANSLATIONS = [
    ['Stable Diffusion web UI', 'Stable Diffusion AI 绘图 Web 界面'],
    ['Remotion video', 'Remotion 视频编程工具 — 用 React 代码创建视频和动画'],
    ['MediaPipe Hand Landmarker', 'MediaPipe 手部关键点实时检测'],
    ['MediaPipe', 'MediaPipe AI 视觉检测'],
  ];

  for (const [pattern, replacement] of TRANSLATIONS) {
    if (pattern instanceof RegExp) {
      if (pattern.test(desc)) return replacement;
    } else if (desc.includes(pattern)) {
      return replacement;
    }
  }

  // Translate common English tech terms
  const TERM_MAP = {
    'Stable Diffusion': 'AI 绘图',
    'Configuration': '配置',
    'video': '视频',
    'desktop': '桌面',
    'tool': '工具',
    'application': '应用',
    'server': '服务',
    'client': '客户端',
    'manager': '管理器',
    'automation': '自动化',
    'generator': '生成器',
    'converter': '转换器',
    'viewer': '查看器',
    'editor': '编辑器',
    'player': '播放器',
    'download': '下载',
    'upload': '上传',
    'scanner': '扫描',
    'monitor': '监控',
    'logger': '日志',
    'tracker': '追踪',
    'handler': '处理器',
    'processor': '处理器',
    'builder': '构建',
    'runner': '运行器',
    'helper': '助手',
    'utility': '工具',
    'script': '脚本',
    'plugin': '插件',
    'extension': '扩展',
    'library': '库',
    'framework': '框架',
    'api': '接口',
    'database': '数据库',
    'cache': '缓存',
    'proxy': '代理',
    'firewall': '防火墙',
    'backup': '备份',
    'restore': '恢复',
    'installer': '安装程序',
    'setup': '安装',
    'config': '配置',
    'test': '测试',
    'debug': '调试',
    'deploy': '部署',
    'build': '编译',
    'release': '发布',
    'package': '打包',
    'bundle': '打包',
    'docker': '容器',
    'kubernetes': '编排',
    'git': '版本管理',
    'ci/cd': '持续集成',
    'pipeline': '流水线',
    'workflow': '工作流',
    'bot': '机器人',
    'crawler': '爬虫',
    'spider': '爬虫',
    'scraper': '抓取',
    'parser': '解析器',
    'encoder': '编码器',
    'decoder': '解码器',
    'compressor': '压缩器',
    'encrypt': '加密',
    'decrypt': '解密',
    'hash': '哈希',
    'signature': '签名',
    'token': '令牌',
    'auth': '认证',
    'login': '登录',
    'register': '注册',
    'profile': '个人资料',
    'settings': '设置',
    'dashboard': '仪表盘',
    'report': '报表',
    'analytics': '分析',
    'statistics': '统计',
    'notification': '通知',
    'message': '消息',
    'chat': '聊天',
    'email': '邮件',
    'sms': '短信',
    'push': '推送',
    'webhook': '回调',
    'scheduler': '调度器',
    'cron': '定时任务',
    'queue': '队列',
    'worker': '工作进程',
    'job': '任务',
    'task': '任务',
    'agent': '代理',
    'skill': '技能',
    'swarm': '群',
    'memory': '记忆',
    'learning': '学习',
  };

  let translated = desc;
  for (const [en, zh] of Object.entries(TERM_MAP)) {
    const regex = new RegExp('\\b' + en + '\\b', 'gi');
    translated = translated.replace(regex, zh);
  }

  // If the whole description is just the directory name and it's English
  if (desc === dirName && !/[一-鿿]/.test(desc)) {
    return dirName + ' 项目';
  }

  return translated;
}

function extractFromMarkdown(content, dirName) {
  if (!content) return '';
  const lines = content.split('\n');
  let headingText = '';
  const candidates = [];
  let headingSkipped = false;
  let lineNum = 0;

  for (const line of lines) {
    lineNum++;
    const trimmed = line.trim();
    if (!trimmed) { headingSkipped = false; continue; }

    // Skip HTML tags and metadata
    if (trimmed.startsWith('<')) continue;
    if (trimmed.startsWith('---')) continue;
    if (trimmed.startsWith('name:')) continue;
    if (trimmed.startsWith('type:')) continue;
    if (trimmed.startsWith('[') && trimmed.endsWith(')')) continue; // badge links

    // Markdown headings — only top of file matters. Deep headings are section headers.
    if (trimmed.startsWith('#') && lineNum <= 50) {
      headingSkipped = false;
      const hMatch = trimmed.match(/^(#+)\s*(.+)$/);
      if (hMatch) {
        const level = hMatch[1].length;
        let hText = hMatch[2].trim();
        // Strip common emoji prefixes
        hText = hText.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B50}\u{2702}-\u{27B0}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F300}-\u{1F5FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}]\s*/gu, '').trim();
        // Skip section headings that are clearly not project descriptions
        if (hText && !/^(方式|安装|部署|配置|快速开始|产品预览|功能特性|推送效果|相关项目|License|免责|Sponsor|使用|Usage|Install|Setup|Getting|Features|Preview|赞助|特别感谢|鸣谢|演示|界面|视频演示|Web|API|参考|说明|注意事项|环境|依赖|运行|启动)/i.test(hText)) {
          if (hText === dirName || hText.toLowerCase() === dirName.toLowerCase()) {
            headingSkipped = true; // Next line is likely the real description
          } else {
            headingText = hText;
            const priority = level === 1 ? 7 : level === 2 ? 6 : 5;
            candidates.push({ text: hText, priority });
          }
        }
      }
      continue;
    }

    // description: key (YAML frontmatter style)
    if (trimmed.startsWith('description:') || trimmed.startsWith('description：')) {
      headingSkipped = false;
      const d = trimmed.replace(/^description[：:]\s*/, '').trim();
      if (d) candidates.push({ text: d, priority: 4 });
      continue;
    }

    // Blockquotes — often contain project taglines
    if (trimmed.startsWith('>')) {
      headingSkipped = false;
      const bqText = trimmed.replace(/^>\s*/, '').trim();
      if (bqText.length > 10 && !bqText.startsWith('[') && !bqText.startsWith('<')) {
        candidates.push({ text: bqText, priority: 3 });
      }
      continue;
    }

    // Table rows
    if (trimmed.startsWith('|')) { headingSkipped = false; continue; }

    // Descriptive line (lower threshold for Chinese text which packs more meaning)
    if (trimmed.length > 4) {
      // Penalize lines that are mostly links
      const linkRatio = (trimmed.match(/\[.*?\]\(.*?\)/g) || []).join('').length / Math.max(trimmed.length, 1);
      if (linkRatio < 0.4) {
        let priority;
        const earlyBoost = lineNum <= 30 ? 2 : 0; // Top-of-file lines are more likely descriptions
        if (headingSkipped) {
          priority = 6;
        } else if (/[一-鿿]/.test(trimmed) && trimmed.length > 12) {
          priority = 5 + earlyBoost; // Long Chinese text — likely a project tagline
        } else if (trimmed.length > 30) {
          priority = 3 + earlyBoost;
        } else {
          priority = (trimmed.length > 15 ? 2 : 1) + earlyBoost;
        }
        candidates.push({ text: trimmed, priority });
      }
    }
    headingSkipped = false;
  }

  if (candidates.length === 0) {
    return headingText || '';
  }

  // Pick best: higher priority first, then prefer Chinese, then longer text
  candidates.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    const aChinese = /[一-鿿]/.test(a.text);
    const bChinese = /[一-鿿]/.test(b.text);
    if (aChinese && !bChinese) return -1;
    if (!aChinese && bChinese) return 1;
    return b.text.length - a.text.length;
  });

  return candidates[0].text;
}

function decodeClaudeProjectDir(dirName) {
  const parts = dirName.split('--');
  if (parts.length < 2) return dirName;
  const drive = parts[0];
  const rest = parts.slice(1).join('--');
  const segments = rest.split('-');

  const ALT_SEPS = ['-', '_', ' ']; // alternative separators Claude Code encodes as -

  // Helper: check if a path exists, also return real path (correct case)
  function exists(p) {
    try {
      if (fs.existsSync(p)) return fs.realpathSync.native(p);
    } catch {}
    try {
      const lower = p.replace(/[A-Z]/g, c => c.toLowerCase());
      if (lower !== p && fs.existsSync(lower)) return fs.realpathSync.native(lower);
    } catch {}
    return null;
  }

  // Build path from segments with given separators
  function buildPath(seps) {
    let p = drive + ':\\' + segments[0];
    for (let i = 0; i < seps.length; i++) {
      p += seps[i] + segments[i + 1];
    }
    return p;
  }

  const numBoundaries = segments.length - 1;

  // 1. Try all backslashes (most common case)
  const allSeps = new Array(numBoundaries).fill('\\');
  let found = exists(buildPath(allSeps));
  if (found) return found;

  // 2. Try replacing rightmost boundaries with alt separators
  // Start from the right: progressively try alt separators at each position
  for (let pos = numBoundaries - 1; pos >= 0; pos--) {
    for (const alt of ALT_SEPS) {
      const seps = [...allSeps];
      // Replace boundaries from 'pos' to end with alt separators (joining segments into one dir)
      for (let i = pos; i < numBoundaries; i++) {
        seps[i] = alt;
      }
      let found = exists(buildPath(seps));
      if (found) return found;
      // Also try mixing alt separators (e.g. one boundary is -, another is space)
      if (numBoundaries - pos >= 2) {
        for (let i = pos; i < numBoundaries; i++) {
          for (const alt2 of ALT_SEPS) {
            if (alt2 === alt) continue;
            const seps2 = [...seps];
            seps2[i] = alt2;
            found = exists(buildPath(seps2));
            if (found) return found;
          }
        }
      }
    }
  }

  // 3. Try all boundaries as alt seps but keeping first as backslash
  for (const alt of ALT_SEPS) {
    const seps = new Array(numBoundaries).fill(alt);
    seps[0] = '\\'; // First boundary is always a real path separator
    found = exists(buildPath(seps));
    if (found) return found;
  }

  // Fallback
  return buildPath(allSeps);
}

function decodeCursorProjectDir(dirName) {
  const parts = dirName.split('-');
  if (parts.length < 2) return dirName;
  const drive = parts[0].toUpperCase();
  for (let i = 1; i < parts.length; i++) {
    const tryPath = drive + ':\\' + parts.slice(1, i + 1).join('\\') + '\\' + parts.slice(i + 1).join(' ');
    if (fs.existsSync(tryPath)) return tryPath;
    const tryPath2 = drive + ':\\' + parts.slice(1, i + 1).join('\\') + '\\' + parts.slice(i + 1).join('-');
    if (fs.existsSync(tryPath2)) return tryPath2;
  }
  return drive + ':\\' + parts.slice(1).join('\\');
}

module.exports = { detectProject, decodeClaudeProjectDir, decodeCursorProjectDir };
