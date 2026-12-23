import { cloudConfig, json } from '../../api.js';

export default function handleCloudConfig(request) {
  return request.method === 'GET' ? json(200,cloudConfig()) : json(405,{error:'仅支持 GET'});
}
