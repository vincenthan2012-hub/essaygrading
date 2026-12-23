#!/bin/zsh
set -u
unsetopt BG_NICE

script_dir=${0:A:h}
project_dir="$script_dir"
original_dir="/Users/vincenthan/Documents/ChatGPT/EssayMarking"
if [[ ! -f "$project_dir/start.js" ]]; then
  project_dir="$original_dir"
fi

pause_on_error() {
  print -r -- "$1"
  read -r '?按回车关闭窗口…'
  exit 1
}

[[ -f "$project_dir/start.js" && -f "$project_dir/index.html" ]] ||
  pause_on_error '找不到阅卷室项目。请把启动脚本放回项目目录。'

export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
cd -- "$project_dir" || exit 1
export PORT=3000
url="http://127.0.0.1:$PORT/"

studio_ready() {
  local page
  page=$(/usr/bin/curl --noproxy '*' -fsS --max-time 1 "$url" 2>/dev/null) || return 1
  [[ "$page" == *'<title>阅卷室 · 英语作文批改</title>'* ]]
}

if studio_ready; then
  /usr/bin/open "$url"
  exit $?
fi

command -v node >/dev/null 2>&1 ||
  pause_on_error '找不到 Node.js。请安装 Node.js 22 或更高版本。'

[[ -f node_modules/@supabase/supabase-js/dist/umd/supabase.js ]] ||
  pause_on_error '缺少 Supabase 依赖。请先在项目目录运行 npm ci。'
node ./start.js &
server_pid=$!
trap 'kill "$server_pid" 2>/dev/null || true' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

for attempt in {1..50}; do
  if studio_ready; then
    /usr/bin/open "$url"
    print '阅卷室正在运行。关闭此终端窗口可停止服务。'
    wait "$server_pid"
    exit $?
  fi
  kill -0 "$server_pid" 2>/dev/null || pause_on_error '启动失败，请查看上方错误信息。'
  sleep 0.2
done
pause_on_error '等待服务启动超时，请查看上方错误信息。'
