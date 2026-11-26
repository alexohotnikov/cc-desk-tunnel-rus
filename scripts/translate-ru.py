import concurrent.futures
import json
import re
import threading
import time
import urllib.parse
import urllib.request
from pathlib import Path

folder = Path('localization')
source = json.loads((folder / 'source.json').read_text())
output = folder / 'ru.json'
translations = json.loads(output.read_text()) if output.exists() else {}
lock = threading.Lock()
technical = [
    'CC Desk Tunnel', 'Claude Code', 'Agent SDK', 'PowerShell', 'Git Bash',
    'OpenSSH', 'WebSocket', 'Windows', 'macOS', 'Linux', 'GitHub', 'Claude',
    'Codex', 'Markdown', 'Docker', 'TOTP', 'HTTPS', 'HTTP', 'SFTP', 'SSH',
    'WSS', 'TLS', 'JSON', 'API', 'CLI', 'ccdt', 'VS Code', 'Cursor',
]
protected = re.compile(
    r'```[\s\S]*?```|`[^`\n]+`|__CCDT_EXPR_\d+__|\{(?:device|here)\}'
    r'|https?://[^\s）)<>]+'
    r'|(?<![A-Za-z])(?:' + '|'.join(map(re.escape, technical)) + r')(?![A-Za-z])'
)


def prepare(text):
    saved = []

    def replace(match):
        saved.append(match[0])
        return f'ZXQPH{len(saved)-1:04d}QXZ'

    return protected.sub(replace, text), saved


def restore(text, saved):
    for i, value in enumerate(saved):
        marker = f'ZXQPH{i:04d}QXZ'
        pattern = r'\s*'.join(map(re.escape, marker))
        text, count = re.subn(pattern, lambda _: value, text, flags=re.I)
        if count != 1:
            raise ValueError(f'Translation changed a protected marker ({i}, count={count})')
    if re.search(r'ZXQPH', text, re.I):
        raise ValueError('Unresolved protected marker')
    return text


def request(text):
    params = {'client': 'gtx', 'sl': 'zh-CN', 'tl': 'ru', 'dt': 't', 'q': text}
    url = 'https://translate.googleapis.com/translate_a/single?' + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=40) as response:
        data = json.load(response)
    return ''.join(part[0] for part in data[0] if part[0])


def translate_batch(batch):
    prepared = [prepare(value) for value in batch]
    text = ''.join(f'\u27e6{i:04d}\u27e7\n{value}\n' for i, (value, _) in enumerate(prepared))
    for attempt in range(4):
        try:
            result = request(text)
            chunks = re.split(r'\u27e6\s*(\d{4})\s*\u27e7\s*', result)
            parsed = {int(chunks[i]): chunks[i + 1].strip() for i in range(1, len(chunks), 2)}
            if len(parsed) != len(batch):
                raise ValueError('Translation changed batch separators')
            translated = {}
            for i, original in enumerate(batch):
                value = restore(parsed[i], prepared[i][1])
                if not value:
                    raise ValueError('Empty translation')
                translated[original] = value
            return translated
        except Exception:
            if attempt == 3:
                if len(batch) == 1:
                    raise
                translated = {}
                for original, (value, saved) in zip(batch, prepared):
                    translated[original] = restore(request(value), saved)
                return translated
            time.sleep(1 + 2 * attempt)


pending = [value for value in source if value not in translations]
batches, batch, size = [], [], 0
for value in pending:
    if batch and (size + len(value) > 1150 or len(batch) >= 24):
        batches.append(batch)
        batch, size = [], 0
    batch.append(value)
    size += len(value)
if batch:
    batches.append(batch)
print(f'Translating {len(pending)} public UI text entries in {len(batches)} batches.', flush=True)
completed = 0
with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
    futures = [executor.submit(translate_batch, batch) for batch in batches]
    for future in concurrent.futures.as_completed(futures):
        translations.update(future.result())
        temp = output.with_suffix('.tmp')
        temp.write_text(json.dumps(translations, ensure_ascii=False, indent=2) + '\n')
        temp.replace(output)
        completed += 1
        if completed % 5 == 0 or completed == len(batches):
            print(f'Completed {completed}/{len(batches)} batches; saved {len(translations)} entries.', flush=True)
