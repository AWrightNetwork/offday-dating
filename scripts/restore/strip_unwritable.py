"""Leave out of a Supabase data export (supabase db dump --data-only --use-copy) the COPY blocks for tables the restoring
account may not write (Supabase-managed tables such as storage.buckets_vectors). Prints each one left out and its row
count, and exits 1 if any of them had rows, because then data would be lost.
Usage: python3 strip_unwritable.py data.sql unwritable.txt > data.restorable.sql  (unwritable.txt: schema.table per line)"""
import re, sys

src, deny_file = sys.argv[1], sys.argv[2]
deny = {l.strip() for l in open(deny_file) if l.strip()}
out, skipping, lost, left_out = [], None, 0, []
for line in open(src, encoding='utf-8'):
    if skipping is not None:
        if line.rstrip('\n') == '\\.':
            left_out.append((skipping, rows)); lost += rows; skipping = None
        else:
            rows += 1
        continue
    m = re.match(r'COPY "?([^".\s]+)"?\."?([^".\s(]+)"?', line)
    if m and f'{m.group(1)}.{m.group(2)}' in deny:
        skipping, rows = f'{m.group(1)}.{m.group(2)}', 0
        continue
    out.append(line)
sys.stdout.write(''.join(out))
for t, n in left_out:
    print(f'left out {t}: {n} rows', file=sys.stderr)
sys.exit(1 if lost else 0)
