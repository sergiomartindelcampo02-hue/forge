"""
End-to-end test of ReelCut with Playwright: upload, cut silences, Whisper captions, motion, undo,
persistence and a real 1080x1920 export (checked with ffprobe).

  pip install playwright && python -m playwright install chromium
  npm start                                   # in another terminal
  BASE=http://localhost:3333 python tests/e2e_test.py tests/footage/talk-horizontal.mp4

Needs a horizontal clip with speech and pauses: tests/make_footage.sh makes one.
Screenshots land in tests/results/.
"""
import re, sys, time, subprocess, json
import os
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get('BASE', 'http://localhost:5173')
OUT = os.environ.get('OUT', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'results'))
FOOTAGE = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
errors = []

def shot(page, name):
    page.screenshot(path=f'{OUT}/{name}.png')
    print('screenshot', name)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path=os.environ.get('CHROMIUM_PATH') or None)
    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    page.on('pageerror', lambda e: errors.append(str(e)))

    page.goto(BASE)
    page.evaluate("localStorage.clear()")
    page.reload()
    page.wait_for_load_state('networkidle')
    expect(page.get_by_text('Drop your raw footage here')).to_be_visible()
    shot(page, '01-welcome')

    # Upload
    page.get_by_test_id('file-input').set_input_files(FOOTAGE)
    page.wait_for_selector('.editor', timeout=120_000)
    page.wait_for_load_state('networkidle')
    expect(page.locator('.clip')).to_have_count(1)
    shot(page, '02-editor-imported')

    # Silence removal
    page.get_by_role('button', name='Remove silences').click()
    page.wait_for_function("document.querySelectorAll('.clip').length > 1", timeout=20_000)
    n50 = page.locator('.clip').count()
    stat50 = page.locator('.stat-big').inner_text()
    print('strictness 50 ->', n50, 'clips,', stat50)
    page.get_by_label('Silence removal strictness').fill('95')
    page.wait_for_function(f"document.querySelector('.stat-big').textContent !== '{stat50}'", timeout=20_000)
    page.wait_for_timeout(600)
    print('strictness 95 ->', page.locator('.clip').count(), 'clips,', page.locator('.stat-big').inner_text())
    expect(page.locator('.cut-span').first).to_be_visible()
    shot(page, '03-silences')

    # Captions
    page.get_by_role('button', name=re.compile('Captions')).first.click()
    page.get_by_label('Accuracy').select_option('base')
    page.get_by_role('button', name='Generate captions').click()
    page.wait_for_selector('.tw', timeout=180_000)
    words = page.locator('.tw').all_inner_texts()
    print('transcript:', ' '.join(words))
    assert len(words) > 20, 'expected a transcript'
    expect(page.locator('.track-captions .word').first).to_be_visible()
    # Fix a word through the transcript editor
    page.locator('.tw').nth(1).click()
    page.get_by_label('Edit word').fill('IS')
    page.get_by_role('button', name='Save word').click()
    page.get_by_role('radio', name='Three words, highlighted').click()
    page.wait_for_timeout(300)
    page.locator('.track-captions .word').nth(3).click()
    page.wait_for_timeout(1500)
    shot(page, '04-captions')

    # Motion
    page.locator('.steps').get_by_role('button', name=re.compile('Motion')).click()
    page.get_by_role('button', name='Punch in on every other clip').click()
    assert page.locator('.item-zoom').count() >= 1
    page.get_by_label(re.compile(r'All \d+ cuts')).select_option('zoom-blur')
    expect(page.locator('.cut-marker.has-transition').first).to_be_visible()
    page.get_by_role('button', name=re.compile('Hook headline')).click()
    page.get_by_role('button', name=re.compile('Follow prompt')).click()
    page.get_by_label('Progress bar along the top').check()
    assert page.locator('.item-motion').count() == 2
    # Drag the follow prompt left on the timeline, then undo it
    item = page.locator('.item-motion').nth(1)
    box = item.bounding_box()
    before = box['x']
    page.mouse.move(box['x'] + 20, box['y'] + 10); page.mouse.down(); page.mouse.move(box['x'] - 60, box['y'] + 10, steps=5); page.mouse.up()
    after = page.locator('.item-motion').nth(1).bounding_box()['x']
    print('drag moved graphic by', round(after - before), 'px')
    assert after < before
    page.keyboard.press('Control+z')
    page.wait_for_timeout(200)
    assert abs(page.locator('.item-motion').nth(1).bounding_box()['x'] - before) < 2, 'undo should restore position'
    assert page.get_by_label('Progress bar along the top').is_checked(), 'one undo must only undo one step'
    page.keyboard.press('Control+Shift+z')
    page.wait_for_timeout(200)
    assert page.locator('.item-motion').nth(1).bounding_box()['x'] < before, 'redo should re-apply the drag'
    page.keyboard.press('Control+z')
    # Seek into the hook and screenshot the preview
    page.locator('.track-ruler .lane').click(position={'x': 40, 'y': 10})
    page.wait_for_timeout(1500)
    shot(page, '05-motion')
    page.get_by_label('Show app overlays').check()
    page.wait_for_timeout(300)
    page.locator('.player-frame').screenshot(path=f'{OUT}/05b-preview-safe-zones.png')
    page.get_by_label('Show app overlays').uncheck()

    # Split + delete a clip
    clips_before = page.locator('.clip').count()
    page.locator('.track-ruler .lane').click(position={'x': 300, 'y': 10})
    page.keyboard.press('s')
    page.wait_for_timeout(200)
    assert page.locator('.clip').count() == clips_before + 1, 'split should add a clip'
    page.keyboard.press('Control+z')

    # Footage framing
    page.locator('.steps').get_by_role('button', name=re.compile('Footage')).click()
    page.get_by_role('radio', name='Crop to fill').click()
    page.wait_for_timeout(800)
    page.locator('.player-frame').screenshot(path=f'{OUT}/06-crop-fill.png')
    page.get_by_role('radio', name='Whole shot, blurred fill').click()

    # Persistence: reload and check edits are still there
    page.wait_for_selector('.save-state:text("Saved")', timeout=10_000)
    page.reload()
    page.wait_for_selector('.editor')
    page.wait_for_load_state('networkidle')
    assert page.locator('.item-motion').count() == 2, 'graphics should survive reload'
    assert page.locator('.track-captions .word').count() > 10, 'captions should survive reload'

    # Export
    page.locator('.steps').get_by_role('button', name=re.compile('Export')).click()
    page.get_by_role('button', name='Export video').click()
    t0 = time.time()
    link = page.get_by_role('link', name='Download MP4')
    link.wait_for(timeout=600_000)
    print('export took', round(time.time() - t0), 's')
    shot(page, '07-exported')
    href = link.get_attribute('href')
    with page.expect_download() as dl:
        link.click()
    path = f'{OUT}/export.mp4'
    dl.value.save_as(path)
    info = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', path]))
    v = next(s for s in info['streams'] if s['codec_type'] == 'video')
    a = [s for s in info['streams'] if s['codec_type'] == 'audio']
    print('export:', v['width'], 'x', v['height'], v['codec_name'], v['avg_frame_rate'], 'audio streams', len(a), 'duration', info['format']['duration'])
    assert (v['width'], v['height']) == (1080, 1920)
    assert a, 'export should have audio'
    # Progress bar: top rows of a late frame should be the yellow accent.
    raw = subprocess.check_output(['ffmpeg', '-loglevel', 'error', '-i', path, '-vf', "select='eq(n,300)',crop=200:6:20:2", '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])
    r, g, b = raw[0], raw[1], raw[2]
    print('progress bar pixel', (r, g, b))
    assert r > 200 and g > 170 and b < 120, 'progress bar should be visible in the export'
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', path, '-vf', "select='eq(n,15)+eq(n,95)+eq(n,200)+eq(n,330)',scale=270:480,tile=4x1", '-frames:v', '1', f'{OUT}/export-frames.png'])
    browser.close()

real_errors = [e for e in errors if 'favicon' not in e]
print('console errors:', real_errors if real_errors else 'none')
