import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { providers } from './providers.js';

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
function isLegacyAnonKey(key) {
  if (!key) return false;
  try {
    return JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString('utf8')).role === 'anon';
  } catch {
    return false;
  }
}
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
    const { provider, key, model, messages, imagePrompt } = JSON.parse(body);
    if (!Object.hasOwn(providers, provider) || !key || !model) return json(400, {error:'请填写服务商、API Key 和模型名称'});
    let url = providers[provider] + '/chat/completions';
    let payload = {model, messages};
    if (imagePrompt) {
      const imageEndpoint = {OpenAI:'/images/generations', OpenRouter:'/images', SiliconFlow:'/images/generations'}[provider];
      if (!imageEndpoint) return json(400, {error:'生图测试支持 OpenAI、OpenRouter 和 SiliconFlow'});
      url = providers[provider] + imageEndpoint;
      payload = {model, prompt:imagePrompt};
    }
    let result, data;
    try {
      result = await fetch(url, {
        method:'POST', redirect:'error', signal:AbortSignal.timeout(120_000),
        headers:{'Authorization':'Bearer ' + key, 'Content-Type':'application/json'},
        body:JSON.stringify(payload)
      });
      if (!result.ok) {
        if (provider === 'OpenAI' && result.status === 404) {
          const details = await result.json().catch(() => null);
          const endpoint = new URL(url).pathname;
          const requestId = result.headers.get('x-request-id');
          const reference = requestId && /^[a-zA-Z0-9_-]+$/.test(requestId) ? ' 请求编号 ' + requestId + '。' : '';
          const hint = details?.error?.code === 'model_not_found'
            ? '模型不存在或当前 API Key 所属项目无权使用。请核对完整模型 ID 和项目权限。'
            : '该接口或资源不可用。请确认模型支持 ' + endpoint + '。';
          return json(502, {error:'OpenAI HTTP 404（' + endpoint + '）。' + hint + reference});
        }
        const messages = {
          400:'请确认模型名称和当前模型是否支持所需的输入类型。',
          401:'请核对该服务商的 API Key。',
          403:'请检查账号权限、模型访问权限或地区限制。',
          404:'请核对模型名称及服务商区域。',
          413:'请求图片过大，请缩小图片后重试。',
          429:'请检查请求限额及账户余额后重试。'
        };
        return json(502, {error:provider + ' 返回 HTTP ' + result.status + '。' +
          (messages[result.status] || '请检查服务商状态或稍后重试。')});
      }
      data = await result.json();
    } catch (error) {
      const code = error.cause?.code;
      if (error.name === 'TimeoutError' || code === 'UND_ERR_CONNECT_TIMEOUT') {
        return json(504, {error:provider + ' 连接或响应超时。请检查 HTTPS 代理是否开启，再重试。'});
      }
      if (error instanceof SyntaxError) {
        return json(502, {error:provider + ' 返回了无法解析的响应，请检查代理或服务商状态。'});
      }
      const suffix = typeof code === 'string' && /^[A-Z0-9_]+$/.test(code) ? '（' + code + '）' : '';
      return json(502, {error:'无法连接 ' + provider + suffix + '。请检查本地网络和 HTTPS 代理。'});
    }
    if (imagePrompt) {
      const item = (Array.isArray(data.data) ? data.data : data.data?.images || data.images)?.[0];
      const image = item?.b64_json ? 'data:image/png;base64,' + item.b64_json : item?.url;
      return image ? json(200, {image}) : json(502, {error:'服务商未返回可显示的图片'});
    }
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) return json(502, {error:'模型未返回文字，请检查模型配置'});
    json(200, {content});
  } catch (error) {
    if (error instanceof SyntaxError) return json(400, {error:'请求格式无效，请刷新工作台后重试'});
    json(500, {error:'本地工作台处理请求时出错，请重启后重试'});
  }
}).listen(port, host, () => console.log('作文批改工作台 · http://' + host + ':' + port));
