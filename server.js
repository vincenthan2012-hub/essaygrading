import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { cloudConfig, modelResponse } from './api.js';

try {
  process.loadEnvFile(new URL('.env',import.meta.url));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const files = {
  '/supabase-sdk.js': ['node_modules/@supabase/supabase-js/dist/umd/supabase.js', 'text/javascript'],
  '/cloud.js': ['cloud.js', 'text/javascript'],
  '/': ['index.html', 'text/html'],
  '/style.css': ['style.css', 'text/css'],
  '/feedback-pdf.js': ['feedback-pdf.js', 'text/javascript'],
  '/app.js': ['app.js', 'text/javascript'],
  '/rubrics.js': ['rubrics.js', 'text/javascript'],
  '/providers.js': ['providers.js', 'text/javascript']
};
const host = '127.0.0.1';
const port = Number(process.env.PORT || 3000);
http.createServer(async (req, res) => {
  const json = (status, data) => {
    res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    res.end(JSON.stringify(data));
  };
  try {
    if (req.method === 'GET' && req.url === '/api/cloud-config') {
      const url = process.env.SUPABASE_URL?.trim();
      const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
      const valid = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url || '') &&
        (/^sb_publishable_[\w-]+$/.test(key || '') || isLegacyAnonKey(key));
      return json(200,valid ? {url,key} : {});
    }
    if (req.method === 'GET' && Object.hasOwn(files, req.url)) {
      const [file, type] = files[req.url];
      const data = await readFile(new URL(file, import.meta.url));
      res.writeHead(200, {'Content-Type': type + '; charset=utf-8'});
      return res.end(data);
    }
    if (req.method !== 'POST' || req.url !== '/api/model') return json(404, {error:'页面不存在'});
    if (req.headers.origin !== 'http://' + req.headers.host || req.headers['sec-fetch-site'] !== 'same-origin') {
      return json(403, {error:'请从本地工作台发起请求'});
    }
    let body = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 12_000_000) return json(413, {error:'请求过大'});
    }
    const result = await modelResponse(body);
    res.writeHead(result.status,Object.fromEntries(result.headers));
    res.end(await result.text());
  } catch (error) {
    if (error instanceof SyntaxError) return json(400, {error:'请求格式无效，请刷新工作台后重试'});
    json(500, {error:'本地工作台处理请求时出错，请重启后重试'});
  }
}).listen(port, host, () => console.log('作文批改工作台 · http://' + host + ':' + port));
