import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const env = { ...process.env };
const supportsProxy = process.allowedNodeEnvironmentFlags.has('--use-env-proxy');

function macSystemProxy() {
  if (process.platform !== 'darwin') return '';
  try {
    const settings = execFileSync('/usr/sbin/scutil', ['--proxy'], {encoding:'utf8', timeout:2000});
    const enabled = /^\s*HTTPSEnable\s*:\s*1\s*$/m.test(settings);
    const host = settings.match(/^\s*HTTPSProxy\s*:\s*([\w.-]+)\s*$/m)?.[1];
    const port = settings.match(/^\s*HTTPSPort\s*:\s*(\d+)\s*$/m)?.[1];
    return enabled && host && port ? 'http://' + host + ':' + port : '';
  } catch {
    return '';
  }
}

if (supportsProxy && env.NODE_USE_ENV_PROXY !== '0') {
  env.HTTPS_PROXY ||= env.https_proxy || macSystemProxy();
  if (env.HTTPS_PROXY) {
    env.NODE_USE_ENV_PROXY = '1';
    console.log('模型请求使用已配置的 HTTPS 代理。');
  }
}
const server = spawn(process.execPath, [fileURLToPath(new URL('./server.js', import.meta.url))], {
  env, stdio:'inherit'
});
server.on('exit', code => { process.exitCode = code ?? 1; });
for (const signal of ['SIGINT','SIGTERM']) {
  process.on(signal, () => server.kill(signal));
}
