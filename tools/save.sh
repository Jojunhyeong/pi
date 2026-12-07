#!/usr/bin/env bash
# 실행 결과를 저장소에 올린다. 실행 중에 사람이 main 을 고쳐도 기록이 사라지지 않게.
#   tools/save.sh "<커밋 메시지>" <이번 실행이 바꾼 경로>...   (stories/history.json 은 항목별로 합친다)
# 1) 평소: 커밋 → fetch → rebase → push
# 2) rebase 가 충돌하면: 최신 main 으로 되돌린 뒤, 이번 실행이 바꾼 파일만 다시 얹고 history.json 은 항목별로 합친다
# 3) 끝내 못 올리면 실패(exit 1). 성공으로 숨기면 기록이 조용히 사라진다.
set -euo pipefail
msg="$1"; shift
paths=("$@")
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

keep=$(mktemp -d)
for p in "${paths[@]}"; do [ -e "$p" ] && { mkdir -p "$keep/$(dirname "$p")"; cp -r "$p" "$keep/$(dirname "$p")/"; }; done
[ -f stories/history.json ] && cp stories/history.json "$keep/history.ours.json"

git add -A -- "${paths[@]}" stories/history.json 2>/dev/null || true
if git diff --cached --quiet; then echo "저장할 변경 없음"; exit 0; fi
git commit -q -m "$msg"

for i in 1 2 3 4 5; do
  git fetch -q origin main
  if git rebase -q origin/main 2>/dev/null; then
    if git push -q origin HEAD:main; then echo "저장함"; exit 0; fi
    continue
  fi
  git rebase --abort 2>/dev/null || true
  echo "충돌: 최신 main 위에 이번 실행이 바꾼 파일만 다시 얹는다"
  git reset -q --hard origin/main
  for p in "${paths[@]}"; do [ -e "$keep/$p" ] && { rm -rf "$p"; mkdir -p "$(dirname "$p")"; cp -r "$keep/$p" "$p"; }; done
  if [ -f "$keep/history.ours.json" ] && [ -f stories/history.json ]; then
    node tools/merge-history.mjs "$keep/history.ours.json" stories/history.json > "$keep/merged.json"
    cp "$keep/merged.json" stories/history.json
  fi
  git add -A -- "${paths[@]}" stories/history.json
  git diff --cached --quiet && { echo "합쳐 보니 바뀐 것 없음"; exit 0; }
  git commit -q -m "$msg"
  if git push -q origin HEAD:main; then echo "저장함(합쳐서)"; exit 0; fi
  sleep $((i * 5))
done
echo "::error::기록을 저장소에 올리지 못함"
exit 1
