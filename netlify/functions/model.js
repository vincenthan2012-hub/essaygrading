import { json, modelResponse } from '../../api.js';

export default async function handleModel(request) {
  if (request.method !== 'POST') return json(405,{error:'仅支持 POST'});
  if (request.headers.get('origin') !== new URL(request.url).origin ||
      request.headers.get('sec-fetch-site') !== 'same-origin') {
    return json(403,{error:'请从工作台页面发起请求'});
  }
  const body = await request.text();
  if (Buffer.byteLength(body) > 5_000_000) return json(413,{error:'线上请求过大，请缩小图片后重试'});
  return modelResponse(body,25_000);
}
