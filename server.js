const express = require('express');
const path = require('path');
const net = require('net');
const { execSync } = require('child_process');
const { getDB, close } = require('./db');

const app = express();
const PREFERRED_PORT = parseInt(process.env.PORT) || 3456;

app.use(express.json({ type: 'application/json' }));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api', (req, res, next) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  next();
});

app.use('/api/projects', require('./routes/projects'));
app.use('/api/tools', require('./routes/tools'));
app.use('/api', require('./routes/models'));
app.use('/api', require('./routes/references'));
app.use('/api', require('./routes/plugins'));
app.use('/api', require('./routes/configs'));
app.use('/api/history', require('./routes/history'));
app.use('/api', require('./routes/search'));
app.use('/api/scan', require('./routes/scan'));

app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  }
});

function isPortFree(port) {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', () => resolve(false));
    tester.once('listening', () => {
      tester.close();
      resolve(true);
    });
    tester.listen(port);
  });
}

function killPortProcess(port) {
  try {
    if (process.platform === 'win32') {
      execSync(`for /f "tokens=5" %a in ('netstat -ano ^| findstr :${port} ^| findstr LISTENING') do taskkill //F //PID %a 2>nul`, { stdio: 'ignore', timeout: 5000 });
    } else {
      execSync(`lsof -ti:${port} | xargs kill -9 2>/dev/null`, { stdio: 'ignore', timeout: 5000 });
    }
  } catch {}
}

async function startServer(port) {
  const free = await isPortFree(port);
  if (!free) {
    console.log(`端口 ${port} 被占用，尝试清理...`);
    killPortProcess(port);
    await new Promise(r => setTimeout(r, 1000));
  }

  return new Promise((resolve, reject) => {
    const server = app.listen(port, () => {
      console.log(`AI Tools Tracker 运行在 http://localhost:${port}`);
      resolve(server);
    });
    server.on('error', async (err) => {
      if (err.code === 'EADDRINUSE') {
        if (port < PREFERRED_PORT + 10) {
          console.log(`端口 ${port} 仍被占用，尝试端口 ${port + 1}...`);
          resolve(startServer(port + 1));
        } else {
          reject(new Error(`端口 ${PREFERRED_PORT}-${port} 全部被占用`));
        }
      } else {
        reject(err);
      }
    });
  });
}

process.on('SIGINT', () => { close(); process.exit(); });
process.on('SIGTERM', () => { close(); process.exit(); });

getDB().then(async () => {
  try {
    await startServer(PREFERRED_PORT);
  } catch (err) {
    console.error('启动失败:', err.message);
    close();
    process.exit(1);
  }
});
