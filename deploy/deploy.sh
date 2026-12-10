#!/usr/bin/env bash
# JCloud에 빌드 결과를 올리는 스크립트
#
# 필요한 것: 프로젝트 폴더의 .env (Firebase 설정), JCloud 인스턴스의 SSH 키
# 사용법 (Git Bash 등):
#   JCLOUD_KEY=~/Downloads/키.pem JCLOUD_PORT=13095 bash deploy/deploy.sh
# 선택: JCLOUD_HOST (기본 s.jedutools.io), JCLOUD_USER (기본 ubuntu)
set -euo pipefail

: "${JCLOUD_KEY:?JCLOUD_KEY(SSH 키 파일 경로)를 지정하세요}"
: "${JCLOUD_PORT:?JCLOUD_PORT(SSH 접속 포트)를 지정하세요}"
HOST="${JCLOUD_HOST:-s.jedutools.io}"
USER_NAME="${JCLOUD_USER:-ubuntu}"
SSH=(ssh -i "$JCLOUD_KEY" -p "$JCLOUD_PORT" -o BatchMode=yes "$USER_NAME@$HOST")

cd "$(dirname "$0")/.."
[ -f .env ] || { echo ".env가 없습니다. Firebase 설정 없이 빌드하면 로컬 모드가 됩니다." >&2; exit 1; }

echo "1) 테스트와 빌드"
npm test
npm run build

echo "2) 서버에 nginx 설정 (처음 한 번이면 충분하지만 매번 같은 결과)"
"${SSH[@]}" 'command -v nginx >/dev/null || (sudo apt-get update -qq && sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nginx)'
scp -i "$JCLOUD_KEY" -P "$JCLOUD_PORT" -o BatchMode=yes deploy/nginx.conf "$USER_NAME@$HOST:/tmp/jbnu-bingang.conf"
"${SSH[@]}" 'sudo mv /tmp/jbnu-bingang.conf /etc/nginx/sites-available/jbnu-bingang \
  && sudo ln -sf /etc/nginx/sites-available/jbnu-bingang /etc/nginx/sites-enabled/jbnu-bingang \
  && sudo rm -f /etc/nginx/sites-enabled/default \
  && sudo nginx -t -q'

echo "3) 빌드 결과 올리기 (새 폴더에 올린 뒤 한 번에 바꿔서, 올리는 중에 반쯤 바뀐 화면이 보이지 않게)"
tar -czf /tmp/jbnu-dist.tgz -C dist .
scp -i "$JCLOUD_KEY" -P "$JCLOUD_PORT" -o BatchMode=yes /tmp/jbnu-dist.tgz "$USER_NAME@$HOST:/tmp/jbnu-dist.tgz"
"${SSH[@]}" 'set -e
  sudo rm -rf /var/www/jbnu-bingang.new && sudo mkdir -p /var/www/jbnu-bingang.new
  sudo tar -xzf /tmp/jbnu-dist.tgz -C /var/www/jbnu-bingang.new
  sudo rm -rf /var/www/jbnu-bingang.old
  [ -d /var/www/jbnu-bingang ] && sudo mv /var/www/jbnu-bingang /var/www/jbnu-bingang.old
  sudo mv /var/www/jbnu-bingang.new /var/www/jbnu-bingang
  sudo chown -R www-data:www-data /var/www/jbnu-bingang
  sudo systemctl reload nginx
  rm -f /tmp/jbnu-dist.tgz'
rm -f /tmp/jbnu-dist.tgz

echo "4) 완료: 서버에서 index.html 응답 확인"
"${SSH[@]}" 'curl -s -o /dev/null -w "HTTP %{http_code}\n" http://localhost/'
