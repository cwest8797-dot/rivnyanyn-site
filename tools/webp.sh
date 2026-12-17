#!/usr/bin/env bash
# Стискає фото новин і обкладинки рубрик у WebP (повний розмір і 480 px для телефонів).
# Якщо cwebp недоступний — нічого не робить, сайт просто віддаватиме JPG.
set -u
command -v cwebp >/dev/null 2>&1 || { echo "cwebp не знайдено, пропускаю"; exit 0; }
n=0
while IFS= read -r -d '' f; do
  b="${f%.jpg}"
  if [ ! -s "$b.webp" ] || [ "$f" -nt "$b.webp" ]; then cwebp -quiet -q 78 -m 4 "$f" -o "$b.webp" || rm -f "$b.webp"; n=$((n+1)); fi
  if [ ! -s "$b-480.webp" ] || [ "$f" -nt "$b-480.webp" ]; then cwebp -quiet -q 75 -m 4 -resize 480 0 "$f" -o "$b-480.webp" || rm -f "$b-480.webp"; fi
done < <(find public/img/news public/img/rubric -name '*.jpg' -print0)
echo "WebP: оброблено нових файлів: $n"
