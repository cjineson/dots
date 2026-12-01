/// <reference lib="dom" />
import { expect, test } from '@playwright/test';

test('dashboard loads and opens Settings', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Open Settings' })).toBeVisible({ timeout: 45_000 });
  await page.getByRole('button', { name: 'Open Settings' }).click();
  await expect(page.getByText('Export', { exact: true })).toBeVisible();

  expect(errors).toEqual([]);
});

test('appearance toolbar keeps options mutually exclusive', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Settings' }).click();
  const appearanceControls = page.getByTestId('appearance-toolbar').locator('[role="button"], [role="switch"]');
  await expect(appearanceControls.nth(2)).toHaveAttribute('aria-label', 'App background image options');
  await expect(appearanceControls.last()).toHaveAttribute('aria-label', 'High contrast');
  await expect(page.getByRole('button', { name: 'Light theme' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Theme options' }).click();
  await expect(page.getByRole('button', { name: 'Light theme' })).toBeVisible();
  await page.getByRole('button', { name: 'Colour palette options' }).click();
  await expect(page.getByRole('button', { name: 'Light theme' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Aqua palette' }).click();
  await expect(page.getByRole('button', { name: 'Colour palette options' })).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('button', { name: 'Theme options' }).click();
  await page.getByRole('button', { name: 'Light theme' }).click();
  await expect(page.getByRole('button', { name: 'Theme options' })).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('switch', { name: 'High contrast' }).click();
  await expect(page.getByRole('switch', { name: 'High contrast' })).toBeChecked();
  await page.getByRole('link', { name: 'Dashboard, back' }).click();
  await page.getByRole('button', { name: 'Open Settings' }).click();
  await expect(page.getByRole('switch', { name: 'High contrast' })).toBeChecked();
  await page.getByRole('button', { name: 'Colour palette options' }).click();
  await expect(page.getByRole('button', { name: 'Aqua palette' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Theme options' }).click();
  await expect(page.getByRole('button', { name: 'Light theme' })).toHaveAttribute('aria-pressed', 'true');
});

test('appearance toolbar keeps Fill and all controls on one row on narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Settings' }).click();
  const toolbar = page.getByTestId('appearance-toolbar');
  const controls = toolbar.locator('[role="button"], [role="switch"]');
  await expect(controls).toHaveCount(6);
  await expect(page.getByRole('button', { name: 'Choose app background colour' }).getByText('Fill', { exact: true })).toBeVisible();
  const positions = await controls.evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().top));
  expect(Math.max(...positions) - Math.min(...positions)).toBeLessThan(1);
  await page.getByRole('switch', { name: 'High contrast' }).click();
  await expect(page.getByRole('switch', { name: 'High contrast' })).toBeChecked();
  await page.getByRole('button', { name: 'Choose app background colour' }).click();
  await expect(page.getByLabel('App background colour hex')).toBeVisible();
});

test('wide background images can be enlarged beyond 200% to fill the screen', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Settings' }).click();
  await page.getByRole('button', { name: 'App background image options' }).click();
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 300;
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose app background image' }).click();
  await (await chooser).setFiles({ name: 'wide.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') });
  const larger = page.getByRole('button', { name: 'Make app background image larger' });
  for (let i = 0; i < 11; i++) await larger.click();
  await expect(page.getByText('Image size: 210%')).toBeVisible();
  await page.getByRole('button', { name: 'Move app background image right' }).click();
  const fill = page.getByRole('button', { name: 'Fill screen with app background image' });
  await expect(fill).toBeEnabled();
  await fill.click();
  const preview = page.getByTestId('app-background-preview');
  const imageToolbar = page.getByTestId('app-background-image-toolbar');
  await expect(imageToolbar.getByRole('button', { name: 'App background image position options' })).toBeVisible();
  await expect(imageToolbar.getByRole('button', { name: 'App background image filter options' })).toBeVisible();
  await expect(imageToolbar.getByRole('button', { name: 'Make app background image larger' })).toBeVisible();
  const previewImage = page.getByTestId('app-background-preview-image');
  await expect.poll(async () => previewImage.evaluate((element) => {
    const matrix = new DOMMatrix(getComputedStyle(element).transform);
    return [matrix.e, matrix.f];
  })).toEqual([0, 0]);
  await expect.poll(async () => {
    const box = (await preview.boundingBox())!;
    const scale = await previewImage.evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).a);
    const fittedHeight = Math.min(box.height, box.width / 4);
    return fittedHeight * scale / box.height;
  }).toBeGreaterThanOrEqual(1);
  const size = await page.getByText(/^Image size: \d+%$/).textContent();
  await page.getByRole('link', { name: 'Dashboard, back' }).click();
  await page.getByRole('button', { name: 'Open Settings' }).click();
  await page.getByRole('button', { name: 'App background image options' }).click();
  await expect(page.getByText(size!, { exact: true })).toBeVisible();
});

test('background image filters update the preview and persist across screens', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Settings' }).click();
  await page.getByRole('button', { name: 'App background image options' }).click();
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 100;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ff0000';
    context.fillRect(0, 0, 100, 100);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose app background image' }).click();
  await (await chooser).setFiles({ name: 'red.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') });
  const preview = page.getByTestId('app-background-preview');
  const redPixel = async () => {
    const screenshot = await preview.screenshot();
    return page.evaluate(async (data) => {
      const picture = new Image();
      picture.src = `data:image/png;base64,${data}`;
      await picture.decode();
      const canvas = document.createElement('canvas');
      canvas.width = picture.width;
      canvas.height = picture.height;
      const context = canvas.getContext('2d')!;
      context.drawImage(picture, 0, 0);
      return context.getImageData(Math.floor(picture.width / 4), Math.floor(picture.height / 2), 1, 1).data[0];
    }, screenshot.toString('base64'));
  };
  await expect(page.getByTestId('app-background-preview-image').locator('img')).toBeAttached();
  const originalRed = await redPixel();
  await page.getByRole('button', { name: 'App background image filter options' }).click();
  await expect(page.getByRole('button', { name: 'Make app background image larger' })).toHaveCount(0);
  for (let i = 0; i < 10; i++) await page.getByRole('button', { name: 'More background image darkness' }).click();
  await expect(page.getByTestId('app-background-preview-darkness')).toHaveCSS('opacity', '1');
  expect(await redPixel()).toBeLessThan(originalRed - 20);
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'More background image softness' }).click();
  await expect(page.getByTestId('app-background-image').filter({ visible: true }).locator('div').first()).toHaveCSS('filter', 'blur(3px)');
  await expect(page.getByTestId('app-background-preview-image').locator('div').first()).toHaveCSS('filter', /blur\(/);
  await page.getByRole('link', { name: 'Dashboard, back' }).click();
  await expect(page.getByTestId('app-background-darkness').filter({ visible: true })).toHaveCSS('opacity', '1');
  await expect(page.getByTestId('app-background-image').filter({ visible: true }).locator('div').first()).toHaveCSS('filter', 'blur(3px)');
  await page.getByRole('button', { name: 'Open Settings' }).click();
  await page.getByRole('button', { name: 'App background image options' }).click();
  await page.getByRole('button', { name: 'App background image filter options' }).click();
  await page.getByRole('button', { name: 'Less background image softness' }).click();
  await page.getByRole('button', { name: 'Less background image darkness' }).click();
  await expect(page.getByTestId('app-background-image').filter({ visible: true }).locator('div').first()).toHaveCSS('filter', 'blur(2px)');
  await expect(page.getByTestId('app-background-preview-darkness')).toHaveCSS('opacity', '0.9');
  await page.getByRole('button', { name: 'App background image position options' }).click();
  await expect(page.getByRole('button', { name: 'More background image softness' })).toHaveCount(0);
  await page.getByRole('button', { name: 'App background image filter options' }).click();
  await page.getByRole('button', { name: 'Reset background image filters' }).click();
  await expect(page.getByTestId('app-background-preview-darkness')).toHaveCount(0);
  await expect(page.getByTestId('app-background-image').filter({ visible: true }).locator('div').first()).toHaveCSS('filter', 'none');
});

test('dashboard and performance cards reveal the softened app background', async ({ page }) => {
  await page.goto('/');
  const groupImage = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 10;
    return canvas.toDataURL('image/png');
  });
  const song = (id: string, title: string) => ({
    id, title, notes_raw_text: 'C G', font_size: 18, cue_document: null, tags: null,
    group_id: null, sort_order: null, is_note: 0,
  });
  const snapshot = {
    format: 'dots-library-snapshot', version: 1, exportedAt: '2026-01-01T00:00:00.000Z',
    groups: [
      { id: 'group', name: 'Band', order_index: 0, description: 'Band details' },
      { id: 'custom', name: 'Custom', order_index: 1, image: groupImage, image_background: '#123456' },
    ],
    setlists: [{
      id: 'setlist', name: 'Setlist', order_index: 0, group_id: 'group', location: null, latitude: null,
      longitude: null, notes: '[ ] Remember', date: null, time: null,
      items: [{ kind: 'song', id: 'song', sort_order: 0 }, { kind: 'break', id: 'break', sort_order: 1, duration_minutes: 10 }],
    }],
    songs: [song('song', 'Song'), song('solo', 'Solo')],
  };
  await page.getByRole('button', { name: 'Open Settings' }).click();
  const archive = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await (await archive).setFiles({ name: 'library.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(snapshot)) });
  await page.getByRole('button', { name: 'Replace current library' }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm and apply' }).click();
  await page.getByRole('link', { name: 'Dashboard, back' }).click();
  const cards = [page.getByTestId('dashboard-setlist-card'), page.getByTestId('dashboard-songs-card'),
    page.getByTestId('group-details-card').first()];
  const customGroup = page.getByTestId('group-details-card').last();
  for (const card of cards) await expect(card).not.toHaveCSS('background-color', /rgba/);
  await expect(customGroup).toHaveCSS('background-color', 'rgb(18, 52, 86)');
  await page.getByRole('button', { name: 'Play Solo' }).click();
  await expect(page.getByTestId('performance-card')).toHaveCSS('background-color', 'rgb(30, 30, 30)');
  await page.getByRole('button', { name: 'Open Settings' }).click();
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 10;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ff0000';
    context.fillRect(0, 0, 10, 10);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.getByRole('button', { name: 'App background image options' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose app background image' }).click();
  await (await chooser).setFiles({ name: 'background.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') });
  await expect(page.getByTestId('app-background-image').filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export', exact: true })).toHaveCSS('background-color', /rgba\(.+, 0\.5/);
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await expect(page.getByTestId('export-group-card').first()).toHaveCSS('background-color', /rgba\(.+, 0\.5/);
  await page.getByRole('link', { name: /back$/ }).filter({ visible: true }).click();
  await page.getByRole('link', { name: /back$/ }).filter({ visible: true }).click();
  await expect(page.getByTestId('performance-card')).toHaveCSS('background-color', /rgba\(30, 30, 30, 0\.5/);
  await expect(page.getByTestId('app-background-image').filter({ visible: true })).toBeVisible();
  await page.getByRole('button', { name: 'Go to Dashboard' }).click();
  for (const card of cards) await expect(card).toHaveCSS('background-color', /rgba\(.+, 0\.5/);
  await expect(customGroup).toHaveCSS('background-color', 'rgb(18, 52, 86)');
  await page.getByRole('button', { name: 'Edit Band group' }).click();
  await expect(page.getByTestId('group-image-preview-container')).toHaveCSS('background-color', /rgba\(.+, 0\.5/);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Edit Solo', exact: true }).click();
  await expect(page.getByTestId('song-editor-block-card').first()).toHaveCSS('background-color', /rgba\(.+, 0\.5/);
  await expect(page.getByTestId('song-editor-preview-card')).toHaveCSS('background-color', /rgba\(.+, 0\.5/);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Play Setlist' }).click();
  for (const id of ['flow-notes-card', 'flow-song-card', 'flow-break-card']) {
    await expect(page.getByTestId(id)).toHaveCSS('background-color', /rgba\(.+, 0\.5/);
  }
  await page.getByRole('button', { name: 'Open Settings' }).click();
  await page.getByRole('button', { name: 'App background image options' }).click();
  await expect(page.getByRole('button', { name: 'Remove app background image' })).toBeVisible();
  await page.getByRole('link', { name: /back$/ }).filter({ visible: true }).click();
  await page.getByRole('button', { name: 'Go to Dashboard' }).click();
  await page.getByRole('button', { name: 'Open Settings' }).click();
  const secondArchive = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await (await secondArchive).setFiles({ name: 'library.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(snapshot)) });
  await page.getByRole('button', { name: 'Replace current library' }).click();
  await expect(page.getByTestId('snapshot-confirmation-card')).toHaveCSS('background-color', /rgba\(.+, 0\.5/);
  await page.getByRole('button', { name: 'Back to preview' }).click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'App background image options' }).click();
  await page.getByRole('button', { name: 'Remove app background image' }).click();
  await page.getByRole('link', { name: 'Dashboard, back' }).click();
  for (const card of cards) await expect(card).not.toHaveCSS('background-color', /rgba/);
});

test('app background settings apply across screens and can be cleared', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Settings' }).click();
  await expect(page.getByTestId('app-background')).toHaveCount(0);
  await page.getByRole('button', { name: 'Choose app background colour' }).click();
  await page.getByRole('radio', { name: 'Background White' }).click();
  await expect(page.getByTestId('app-background').filter({ visible: true })).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  const colourArea = page.getByTestId('colour-picker-area');
  const areaBox = await colourArea.boundingBox();
  if (!areaBox) throw new Error('Colour selector is not visible');
  await colourArea.click({ position: { x: areaBox.width - 4, y: 4 } });
  await expect.poll(() => page.getByLabel('App background colour hex').inputValue()).not.toBe('#FFFFFF');
  const pickedColour = await page.getByLabel('App background colour hex').inputValue();
  await expect(page.getByTestId('app-background').filter({ visible: true })).toHaveCSS('background-color',
    `rgb(${parseInt(pickedColour.slice(1, 3), 16)}, ${parseInt(pickedColour.slice(3, 5), 16)}, ${parseInt(pickedColour.slice(5, 7), 16)})`);
  await page.getByRole('button', { name: 'Done choosing app background colour' }).click();
  await page.getByRole('button', { name: 'Choose app background colour' }).click();
  await expect(page.getByLabel('App background colour hex')).toHaveValue(pickedColour);
  await page.getByLabel('App background colour hex').fill('#123456');
  await expect(page.getByTestId('app-background').filter({ visible: true })).toHaveCSS('background-color', 'rgb(18, 52, 86)');
  await page.getByLabel('App background colour hex').fill('#123');
  await expect(page.getByRole('alert')).toContainText('#RRGGBB');
  await expect(page.getByTestId('app-background').filter({ visible: true })).toHaveCSS('background-color', 'rgb(18, 52, 86)');
  await page.getByRole('link', { name: 'Dashboard, back' }).click();
  await expect(page.getByTestId('app-background').filter({ visible: true })).toHaveCSS('background-color', 'rgb(18, 52, 86)');
  await page.getByRole('button', { name: 'Open Settings' }).click();
  await page.getByRole('button', { name: 'Choose app background colour' }).click();
  await expect(page.getByLabel('App background colour hex')).toHaveValue('#123456');
  await page.getByRole('button', { name: 'Done choosing app background colour' }).click();
  await expect(page.getByTestId('app-background').filter({ visible: true })).toHaveCSS('background-color', 'rgb(18, 52, 86)');
  await page.getByRole('button', { name: 'App background gradient options' }).click();
  await page.getByRole('button', { name: 'Warm background gradient' }).click();
  await expect(page.getByTestId('app-background-gradient').filter({ visible: true })).toBeVisible();
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 3600;
    canvas.height = 1800;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#FF0000';
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'App background image options' }).click();
  await page.getByRole('button', { name: 'Choose app background image' }).click();
  await (await chooser).setFiles({ name: 'background.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  const backgroundImage = page.getByTestId('app-background-image').filter({ visible: true }).locator('img');
  await expect.poll(() => backgroundImage.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight])).toEqual([3072, 1536]);
  const imageView = page.getByTestId('app-background-image').filter({ visible: true });
  await expect(imageView.locator('div').first()).toHaveCSS('background-size', 'contain');
  await page.getByRole('button', { name: 'Make app background image smaller' }).click();
  await expect(imageView).toHaveCSS('transform', 'matrix(0.9, 0, 0, 0.9, 0, 0)');
  await expect(imageView.locator('div').first()).toHaveCSS('background-size', 'contain');
  await page.getByRole('button', { name: 'Make app background image larger' }).click();
  const portrait = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 1200;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#00FF00';
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const replacement = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose app background image' }).click();
  await (await replacement).setFiles({ name: 'portrait.png', mimeType: 'image/png', buffer: Buffer.from(portrait, 'base64') });
  await expect.poll(() => backgroundImage.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight])).toEqual([600, 1200]);
  await expect(imageView.locator('div').first()).toHaveCSS('background-size', 'contain');
  await expect(page.getByRole('button', { name: 'Choose app background colour' })).toBeEnabled();
  await page.getByRole('button', { name: 'Make app background image larger' }).click();
  await expect(page.getByText('Image size: 110%')).toBeVisible();
  await expect(page.getByTestId('app-background-image').filter({ visible: true })).toHaveCSS('transform', 'matrix(1.1, 0, 0, 1.1, 0, 0)');
  await page.getByRole('button', { name: 'Move app background image right' }).click();
  await page.getByRole('button', { name: 'Move app background image down' }).click();
  const preview = page.getByTestId('app-background-preview');
  await preview.scrollIntoViewIfNeeded();
  const previewBox = await preview.boundingBox();
  if (!previewBox) throw new Error('Background preview is not visible');
  await page.mouse.move(previewBox.x + previewBox.width / 2, previewBox.y + previewBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(previewBox.x + previewBox.width * 0.65, previewBox.y + previewBox.height * 0.4, { steps: 5 });
  await page.mouse.up();
  const imagePosition = async (testId: string) => page.getByTestId(testId).filter({ visible: true }).evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const matrix = new DOMMatrix(getComputedStyle(element).transform);
    return [matrix.e / (rect.width / matrix.a) * 100, matrix.f / (rect.height / matrix.d) * 100];
  });
  await expect.poll(async () => Math.abs((await imagePosition('app-background-preview-image'))[0] - 20)).toBeLessThan(1.5);
  await expect.poll(async () => (await imagePosition('app-background-preview-image'))[1]).toBeCloseTo(-5, 0);
  await expect.poll(async () => Math.abs((await imagePosition('app-background-preview-image'))[0] - (await imagePosition('app-background-image'))[0])).toBeLessThan(0.25);
  for (const viewport of [{ width: 1024, height: 1366 }, { width: 1366, height: 1024 }]) {
    await page.setViewportSize(viewport);
    await expect.poll(async () => {
      const screen = (await page.getByTestId('app-background').filter({ visible: true }).boundingBox())!;
      const previewBounds = (await preview.boundingBox())!;
      return previewBounds.width / previewBounds.height - screen.width / screen.height;
    }).toBeCloseTo(0, 1);
    await expect.poll(async () => Math.abs((await imagePosition('app-background-preview-image'))[0] - (await imagePosition('app-background-image'))[0])).toBeLessThan(0.25);
    await expect.poll(async () => Math.abs((await imagePosition('app-background-preview-image'))[1] - (await imagePosition('app-background-image'))[1])).toBeLessThan(0.25);
  }
  await page.setViewportSize({ width: 420, height: 860 });
  await page.getByRole('link', { name: 'Dashboard, back' }).click();
  await expect(page.getByRole('button', { name: 'Open Settings' })).toBeVisible();
  await expect(page.getByTestId('app-background').filter({ visible: true })).toHaveCSS('background-color', 'rgb(18, 52, 86)');
  await expect(page.getByTestId('app-background-image').filter({ visible: true })).toBeVisible();
  await expect.poll(async () => Math.abs((await imagePosition('app-background-image'))[0] - 20)).toBeLessThan(1.5);
  await expect.poll(async () => (await imagePosition('app-background-image'))[1]).toBeCloseTo(-5, 0);
  await page.getByRole('button', { name: 'Create a group', exact: true }).click({ force: true });
  await expect(page.getByLabel('Group name')).toBeVisible();
  await expect(page.getByTestId('app-background-gradient').filter({ visible: true })).toBeVisible();
  await page.getByLabel('Group name').fill('Background group');
  const groupChooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Load image' }).click();
  await (await groupChooser).setFiles({ name: 'group.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  await expect(page.getByLabel('Group image preview')).toBeVisible();
  await page.getByRole('button', { name: 'Create group' }).click();
  const detailsArea = page.getByTestId('group-details-area');
  const detailsCard = page.getByTestId('group-details-card');
  await expect(detailsArea).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(page.getByTestId('app-background-image').filter({ visible: true })).toBeVisible();
  await expect.poll(async () => (await detailsArea.boundingBox())!.width - (await detailsCard.boundingBox())!.width).toBeGreaterThan(1);
  await page.getByRole('button', { name: 'Open Settings' }).click();
  await page.getByRole('button', { name: 'App background image options' }).click();
  await expect(page.getByText('Image size: 110%')).toBeVisible();
  await expect.poll(async () => Math.abs((await imagePosition('app-background-preview-image'))[0] - 20)).toBeLessThan(1.5);
  await preview.scrollIntoViewIfNeeded();
  const touchBox = await preview.boundingBox();
  if (!touchBox) throw new Error('Background preview is not visible');
  const touch = await page.context().newCDPSession(page);
  const touchX = touchBox.x + touchBox.width / 2;
  const touchY = touchBox.y + touchBox.height / 2;
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: touchX, y: touchY }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: touchX, y: touchY + touchBox.height * 0.1 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.detach();
  await expect.poll(async () => (await imagePosition('app-background-preview-image'))[1]).toBeCloseTo(5, 0);
  await page.getByRole('button', { name: 'Reset app background image size and position' }).click();
  await expect(page.getByText('Image size: 100%')).toBeVisible();
  await expect(page.getByTestId('app-background-image').filter({ visible: true })).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
  await page.getByRole('button', { name: 'Remove app background image' }).click();
  await expect(page.getByRole('button', { name: 'Choose app background colour' })).toBeEnabled();
  await page.getByRole('button', { name: 'App background gradient options' }).click();
  await page.getByRole('button', { name: 'None background gradient' }).click();
  await page.getByRole('button', { name: 'Choose app background colour' }).click();
  await page.getByRole('button', { name: 'Use palette background colour' }).click();
  await expect(page.getByTestId('app-background').filter({ visible: true })).toHaveCount(0);
});

test('song editor inserts a tab at the selection', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add song', exact: true }).click();
  const input = page.getByLabel('Edit text cue');
  await input.fill('ABCD');
  await input.press('Home');
  await input.press('ArrowRight');
  await input.press('Shift+ArrowRight');
  await input.press('Shift+ArrowRight');
  await page.getByRole('button', { name: 'Insert tab at cursor' }).click();
  await expect(input).toHaveValue('A\tD');
  await expect(input).toBeFocused();
  await input.press('X');
  await expect(input).toHaveValue('A\tXD');
  await input.press('Tab');
  await expect(input).not.toBeFocused();

  await page.getByRole('button', { name: 'Add table', exact: true }).click();
  const cell = page.getByLabel('Edit table cell 1, 2');
  await cell.fill('EF');
  await cell.press('Home');
  await cell.press('ArrowRight');
  await page.getByRole('button', { name: 'Insert tab at cursor' }).last().click();
  await expect(cell).toHaveValue('E\tF');
  await expect(cell).toBeFocused();
});

test('transparent PNG backgrounds retain alpha and fit in the preview', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Settings' }).click();
  await page.getByRole('button', { name: 'App background image options' }).click();
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 100;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ff0000';
    context.fillRect(300, 20, 200, 60);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose app background image' }).click();
  await (await chooser).setFiles({ name: 'transparent.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') });
  const preview = page.getByTestId('app-background-preview-image');
  await expect(preview.locator('div').first()).toHaveCSS('background-size', 'contain');
  const rendered = preview.locator('img');
  await expect.poll(() => rendered.evaluate((picture: HTMLImageElement) => {
    const canvas = document.createElement('canvas');
    canvas.width = picture.naturalWidth;
    canvas.height = picture.naturalHeight;
    const context = canvas.getContext('2d')!;
    context.drawImage(picture, 0, 0);
    return [context.getImageData(0, 0, 1, 1).data[3], context.getImageData(400, 50, 1, 1).data[3]];
  })).toEqual([0, 255]);
  await expect(page.getByTestId('app-background-image').filter({ visible: true }).locator('div').first()).toHaveCSS('background-size', 'contain');
});

test('group image softness and darkness preview and persist', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Create a group', exact: true }).click({ force: true });
  await page.getByLabel('Group name').fill('Filtered group');
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 100;
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'red';
    context.fillRect(0, 0, 200, 100);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Load image' }).click();
  await (await chooser).setFiles({ name: 'image.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') });
  await page.getByRole('button', { name: 'Colour overlay' }).click();
  await page.getByRole('button', { name: 'More group image softness' }).click();
  await page.getByRole('button', { name: 'More group image darkness' }).click();
  const preview = page.getByLabel('Group image preview');
  await expect(preview.getByTestId('group-image-content').locator('div').first()).toHaveCSS('filter', 'blur(1px)');
  await expect(preview.getByTestId('group-image-darkness')).toHaveCSS('opacity', '0.1');
  await page.getByRole('button', { name: 'Create group' }).click();
  const dashboard = page.getByLabel('Filtered group group image');
  await expect(dashboard.getByTestId('group-image-darkness')).toHaveCSS('opacity', '0.1');
  await expect(dashboard.getByTestId('group-image-content').locator('div').first()).toHaveCSS('filter', 'blur(1px)');
  await page.getByRole('button', { name: 'Edit Filtered group group' }).click();
  await page.getByRole('button', { name: 'Colour overlay' }).click();
  await expect(page.getByRole('button', { name: 'Less group image softness' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Less group image darkness' })).toBeEnabled();
  await page.getByRole('button', { name: 'Crop image' }).click();
  const handle = page.getByLabel('Resize crop from bottom right');
  await handle.scrollIntoViewIfNeeded();
  const box = await handle.boundingBox();
  if (!box) throw new Error('Crop handle is not visible');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 60, box.y + box.height / 2 - 20, { steps: 4 });
  await page.mouse.up();
  await expect(preview.getByTestId('group-image-crop-content').locator('div').first()).toHaveCSS('filter', 'blur(1px)');
  await expect(preview.getByTestId('group-image-darkness')).toHaveCSS('opacity', '0.1');
  await page.getByRole('button', { name: 'Done cropping' }).click();
  await page.getByRole('button', { name: 'Colour overlay' }).click();
  await page.getByRole('button', { name: 'Reset group image softness and darkness' }).click();
  await expect(preview.getByTestId('group-image-darkness')).toHaveCount(0);
  await expect(preview.getByTestId('group-image-crop-content').locator('div').first()).toHaveCSS('filter', 'none');
  await page.getByRole('button', { name: 'Save group' }).click();
  await expect(dashboard.getByTestId('group-image-darkness')).toHaveCount(0);
});

test('group image crop responds to touch and survives saving', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Create a group', exact: true }).click({ force: true });
  await page.getByLabel('Group name').fill('Crop test');
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 200;
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'red';
    context.fillRect(0, 0, 200, 200);
    context.fillStyle = 'blue';
    context.fillRect(200, 0, 200, 200);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Load image' }).click();
  await (await chooser).setFiles({ name: 'crop.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') });
  await page.getByRole('button', { name: 'Crop image' }).click();
  const toolbar = page.getByTestId('group-image-toolbar');
  const withinToolbar = await toolbar.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    return Array.from(element.querySelectorAll('[role="button"], [role="radio"]')).every((control) => {
      const box = control.getBoundingClientRect();
      return box.left >= bounds.left - 1 && box.right <= bounds.right + 1;
    });
  });
  expect(withinToolbar).toBe(true);
  const handle = page.getByLabel('Resize crop from bottom right');
  await handle.scrollIntoViewIfNeeded();
  const frame = page.getByTestId('crop-selection');
  const topHandle = page.getByLabel('Resize crop from top left');
  const assertHandlesAligned = async () => {
    const selection = await frame.boundingBox();
    const top = await topHandle.boundingBox();
    const bottom = await handle.boundingBox();
    if (!selection || !top || !bottom) throw new Error('Crop controls are not visible');
    expect(top.x + top.width / 2).toBeCloseTo(selection.x, 0);
    expect(top.y + top.height / 2).toBeCloseTo(selection.y, 0);
    expect(bottom.x + bottom.width / 2).toBeCloseTo(selection.x + selection.width, 0);
    expect(bottom.y + bottom.height / 2).toBeCloseTo(selection.y + selection.height, 0);
  };
  await assertHandlesAligned();
  const box = await handle.boundingBox();
  if (!box) throw new Error('Crop handle is not visible');
  const touch = await page.context().newCDPSession(page);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x - 120, y: y - 30 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.detach();
  await expect.poll(async () => (await frame.boundingBox())!.width).toBeLessThan(200);
  await assertHandlesAligned();
  const cropWidth = (await frame.boundingBox())!.width;
  const frameBox = await frame.boundingBox();
  if (!frameBox) throw new Error('Crop selection is not visible');
  await page.mouse.move(frameBox.x + frameBox.width / 2, frameBox.y + frameBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(frameBox.x + frameBox.width / 2 + 40, frameBox.y + frameBox.height / 2 + 10, { steps: 4 });
  await page.mouse.up();
  const preview = page.getByLabel('Group image preview');
  await expect.poll(async () => {
    const imageBox = await preview.getByTestId('group-image-crop-content').boundingBox();
    const previewBox = await preview.boundingBox();
    if (!imageBox || !previewBox) return false;
    return imageBox.width > previewBox.width && imageBox.x < previewBox.x;
  }).toBe(true);
  await page.getByRole('button', { name: 'Done cropping' }).click();
  await page.getByRole('button', { name: 'Create group' }).click();
  await expect(page.getByLabel('Crop test group image')).toBeVisible();
  await expect(page.getByLabel('Crop test group image').getByTestId('group-image-crop-content')).toBeVisible();
  await page.getByRole('button', { name: 'Edit Crop test group' }).click();
  await page.getByRole('button', { name: 'Crop image' }).click();
  await expect.poll(async () => (await frame.boundingBox())!.width).toBeCloseTo(cropWidth, 0);
  await page.getByRole('button', { name: 'Reset crop' }).click();
  await expect.poll(async () => (await frame.boundingBox())!.width).toBeCloseTo(300, 0);
  await assertHandlesAligned();
  const fullHandle = await handle.boundingBox();
  if (!fullHandle) throw new Error('Crop handle is not visible');
  await page.mouse.move(fullHandle.x + fullHandle.width / 2, fullHandle.y + fullHandle.height / 2);
  await page.mouse.down();
  await page.mouse.move(fullHandle.x + fullHandle.width / 2, fullHandle.y + fullHandle.height / 2 - 120, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await frame.boundingBox())!.height).toBeLessThan(40);
  await assertHandlesAligned();
  const expectNoVerticalGap = async (label: string) => {
    const image = page.getByLabel(label);
    await expect.poll(async () => {
      const bounds = await image.boundingBox();
      const content = await image.getByTestId('group-image-crop-viewport').boundingBox();
      if (!bounds || !content) return false;
      return Math.abs(bounds.y - content.y) < 1 && Math.abs(bounds.height - content.height) < 1;
    }).toBe(true);
  };
  await expectNoVerticalGap('Group image preview');
  await page.getByRole('button', { name: 'Done cropping' }).click();
  await page.getByRole('button', { name: 'Save group' }).click();
  await expectNoVerticalGap('Crop test group image');
});

test('group images are optimized and display dimensions can be adjusted', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Create a group', exact: true }).click({ force: true });
  await page.getByLabel('Group name').fill('The Band');
  await page.getByLabel('Group description').fill('Ready for the stage');
  const image = async (width: number, height: number) => page.evaluate(({ width, height }) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#123456';
    context.fillRect(0, 0, canvas.width / 2, canvas.height);
    return canvas.toDataURL('image/png').split(',')[1];
  }, { width, height });
  const upload = async (width: number, height: number) => {
    const data = await image(width, height);
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Load image' }).click();
    await (await chooser).setFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
    await expect(page.getByLabel('Group image preview')).toBeVisible();
  };
  const dimensions = () => page.getByLabel('Group image preview').locator('img').evaluate((element: HTMLImageElement) => [element.naturalWidth, element.naturalHeight]);
  const toolbar = page.getByTestId('group-image-toolbar');
  await expect(toolbar.getByRole('button', { name: 'Load image' })).toBeVisible();
  await upload(320, 240);
  await expect.poll(dimensions).toEqual([320, 240]);
  await upload(1200, 1600);
  await expect.poll(dimensions).toEqual([768, 1024]);
  await upload(1600, 1200);
  await expect.poll(dimensions).toEqual([1024, 768]);
  const controls = toolbar.locator('[role="button"], [role="radio"]');
  await expect(controls.first()).toHaveAttribute('aria-label', 'Load image');
  await expect(controls.last()).toHaveAttribute('aria-label', 'Reset image size');
  const rowsCentered = await toolbar.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const controls = Array.from(element.querySelectorAll('[role="button"], [role="radio"]'));
    const rows = new Map<number, DOMRect[]>();
    for (const control of controls) {
      const rect = control.getBoundingClientRect();
      const row = rows.get(rect.top) ?? [];
      row.push(rect);
      rows.set(rect.top, row);
    }
    return Array.from(rows.values()).every((row) =>
      Math.abs((row[0].left + row[row.length - 1].right) / 2 - (box.left + box.right) / 2) < 2);
  });
  expect(rowsCentered).toBe(true);
  await expect(page.getByText('Original resolution')).not.toBeVisible();
  await expect(page.getByRole('radio', { name: 'Centre' })).toBeChecked();
  await page.getByRole('radio', { name: 'Left' }).click();
  await expect(page.getByLabel('Group image preview')).toHaveCSS('width', '200px');
  await expect(page.getByLabel('Group image preview')).toHaveCSS('align-self', 'flex-start');
  const preview = page.getByLabel('Group image preview');
  const previewContainer = page.getByTestId('group-image-preview-container');
  const handle = page.getByLabel('Resize group image');
  await expect(handle).toBeVisible();
  const drag = async (dx: number, dy: number) => {
    const box = await handle.boundingBox();
    if (!box) throw new Error('Image resize handle is not visible');
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 8 });
    await page.mouse.up();
  };
  await drag(-100, -75);
  const width = parseFloat(await preview.evaluate((element) => getComputedStyle(element).width));
  const height = parseFloat(await preview.evaluate((element) => getComputedStyle(element).height));
  expect(width).toBeGreaterThan(90);
  expect(width).toBeLessThan(110);
  expect(height).toBeCloseTo(width * 3 / 4, 0);
  await page.getByRole('button', { name: 'Make group image larger' }).click();
  await expect.poll(async () => parseFloat(await preview.evaluate((element) => getComputedStyle(element).width))).toBeGreaterThan(width);
  await page.getByRole('button', { name: 'Make group image smaller' }).click();
  await expect(preview).toHaveCSS('width', `${width}px`);
  await expect(preview).toHaveCSS('height', `${height}px`);
  await page.getByRole('button', { name: 'Colour overlay' }).click();
  await page.getByRole('radio', { name: 'Warm' }).click();
  await expect(page.getByRole('button', { name: 'Colour overlay' })).toHaveAttribute('aria-expanded', 'false');
  await expect(preview.getByTestId('group-image-tint')).toHaveCSS('background-color', 'rgba(255, 164, 64, 0.25)');
  await page.getByRole('button', { name: 'Image gradient' }).click();
  await page.getByRole('radio', { name: 'Dark bottom' }).click();
  await expect(page.getByRole('button', { name: 'Image gradient' })).toHaveAttribute('aria-expanded', 'false');
  await expect(preview.getByTestId('group-image-gradient')).toBeVisible();
  await page.getByRole('button', { name: 'Background colour' }).click();
  await expect(page.getByTestId('colour-picker-area')).toBeVisible();
  await page.getByRole('button', { name: 'Colour overlay' }).click();
  await expect(page.getByTestId('colour-picker-area')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Background colour' })).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('radio', { name: 'Rose' }).click();
  await expect(preview.getByTestId('group-image-tint')).toHaveCSS('background-color', 'rgba(255, 80, 135, 0.25)');
  await page.getByRole('button', { name: 'Background colour' }).click();
  const hue = page.getByTestId('colour-picker-hue');
  await hue.scrollIntoViewIfNeeded();
  const hueBox = await hue.boundingBox();
  if (!hueBox) throw new Error('Hue selector is not visible');
  await page.mouse.move(hueBox.x + 2, hueBox.y + hueBox.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(100);
  await page.mouse.move(hueBox.x + hueBox.width / 2, hueBox.y + hueBox.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(hue).toHaveAttribute('aria-valuenow', '180');
  const colourArea = page.getByTestId('colour-picker-area');
  const areaBox = await colourArea.boundingBox();
  if (!areaBox) throw new Error('Colour selector is not visible');
  await colourArea.click({ position: { x: areaBox.width - 2, y: 2 } });
  await expect.poll(async () => {
    const color = await page.getByLabel('Background colour hex').inputValue();
    return /^#[0-9A-F]{6}$/.test(color) && parseInt(color.slice(1, 3), 16) < 10
      && parseInt(color.slice(3, 5), 16) > 240 && parseInt(color.slice(5, 7), 16) > 240;
  }).toBe(true);
  const selectedColor = await page.getByLabel('Background colour hex').inputValue();
  expect(selectedColor).toMatch(/^#[0-9A-F]{6}$/);
  expect(parseInt(selectedColor.slice(1, 3), 16)).toBeLessThan(10);
  expect(parseInt(selectedColor.slice(3, 5), 16)).toBeGreaterThan(240);
  expect(parseInt(selectedColor.slice(5, 7), 16)).toBeGreaterThan(240);
  await expect(previewContainer).toHaveCSS('background-color', `rgb(${parseInt(selectedColor.slice(1, 3), 16)}, ${parseInt(selectedColor.slice(3, 5), 16)}, ${parseInt(selectedColor.slice(5, 7), 16)})`);
  await page.getByLabel('Background colour hex').fill('#123');
  await expect(page.getByRole('button', { name: 'Create group' })).toBeDisabled();
  await expect(page.getByRole('alert')).toContainText('#RRGGBB');
  await page.getByLabel('Background colour hex').fill('#ABCDEF');
  await expect(previewContainer).toHaveCSS('background-color', 'rgb(171, 205, 239)');
  await expect(preview.locator('img')).toHaveCount(1);
  expect((await previewContainer.boundingBox())!.width).toBeGreaterThan(width);
  await page.getByRole('radio', { name: 'Right' }).click();
  await expect(page.getByLabel('Group image preview')).toHaveCSS('align-self', 'flex-end');
  await page.getByRole('button', { name: 'Create group' }).click();
  await expect(page.getByText('Ready for the stage')).toBeVisible();
  const dashboardImage = page.getByLabel('The Band group image');
  const dashboardContainer = dashboardImage.locator('../..');
  await expect(dashboardImage).toBeVisible();
  await expect(dashboardImage).toHaveCSS('width', `${width}px`);
  await expect(dashboardImage).toHaveCSS('height', `${height}px`);
  await expect(dashboardImage).toHaveCSS('align-self', 'flex-end');
  await expect(dashboardImage.getByTestId('group-image-tint')).toBeVisible();
  await expect(dashboardImage.getByTestId('group-image-gradient')).toBeVisible();
  await expect(dashboardContainer).toHaveCSS('background-color', 'rgb(171, 205, 239)');
  await expect(dashboardContainer.getByText('Ready for the stage')).toHaveCSS('color', 'rgb(0, 0, 0)');
  const detailsArea = page.getByTestId('group-details-area');
  await expect(detailsArea).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect.poll(async () => (await dashboardContainer.boundingBox())!.width).toBeCloseTo(width + 24, 0);
  await expect.poll(async () => {
    const card = (await dashboardContainer.boundingBox())!;
    const area = (await detailsArea.boundingBox())!;
    return Math.abs(card.x + card.width - area.x - area.width);
  }).toBeLessThan(1);
  await page.getByRole('button', { name: 'Collapse The Band group' }).click();
  await expect(dashboardImage).toBeVisible();
  await expect(dashboardImage).toHaveCSS('height', `${height}px`);
  await expect(page.getByText('Ready for the stage')).not.toBeVisible();
  await page.getByRole('button', { name: 'Expand The Band group' }).click();
  await expect(dashboardImage).toBeVisible();
  await expect(page.getByText('Ready for the stage')).toBeVisible();
  await page.getByRole('button', { name: 'Edit The Band group' }).click();
  await expect(page.getByLabel('Group description')).toHaveValue('Ready for the stage');
  await expect(page.getByLabel('Group image preview')).toHaveCSS('width', `${width}px`);
  await expect(page.getByRole('radio', { name: 'Right' })).toBeChecked();
  await page.getByRole('button', { name: 'Background colour' }).click();
  await expect(page.getByLabel('Background colour hex')).toHaveValue('#ABCDEF');
  await page.getByRole('radio', { name: 'Background None' }).click();
  await expect(previewContainer).not.toHaveCSS('background-color', 'rgb(171, 205, 239)');
  await page.getByRole('radio', { name: 'Background White' }).click();
  await expect(previewContainer).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.getByRole('button', { name: 'Image gradient' }).click();
  await expect(page.getByRole('radio', { name: 'Dark bottom' })).toBeChecked();
  await page.getByRole('radio', { name: 'Dark top' }).click();
  await expect(page.getByRole('button', { name: 'Image gradient' })).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('button', { name: 'Colour overlay' }).click();
  await expect(page.getByRole('radio', { name: 'Rose' })).toBeChecked();
  await page.getByRole('button', { name: 'Close image options' }).click();
  await expect(page.getByLabel('Group image preview')).toHaveCSS('height', `${height}px`);
  await expect.poll(dimensions).toEqual([1024, 768]);
  const touchBox = await handle.boundingBox();
  if (!touchBox) throw new Error('Image resize handle is not visible');
  const touch = await page.context().newCDPSession(page);
  const x = touchBox.x + touchBox.width / 2;
  const y = touchBox.y + touchBox.height / 2;
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 250, y: y + 200 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.detach();
  await page.getByRole('button', { name: 'Save group' }).click();
  await expect.poll(async () => parseFloat(await dashboardImage.evaluate((element) => getComputedStyle(element).width))).toBeGreaterThan(width);
  await expect(dashboardContainer).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(dashboardContainer.getByText('Ready for the stage')).toHaveCSS('color', 'rgb(0, 0, 0)');
  const dashboardBox = await dashboardContainer.boundingBox();
  const imageBox = await dashboardImage.boundingBox();
  if (!dashboardBox || !imageBox) throw new Error('Dashboard group image is not visible');
  expect(imageBox.x).toBeGreaterThanOrEqual(dashboardBox.x + 11);
  expect(imageBox.x + imageBox.width).toBeLessThanOrEqual(dashboardBox.x + dashboardBox.width - 11);
  expect(dashboardBox.x + dashboardBox.width).toBeLessThanOrEqual(420 - 24);
  expect(dashboardBox.width).toBeCloseTo(imageBox.width + 24, 0);
  await page.getByRole('button', { name: 'Edit The Band group' }).click();
  await page.getByRole('button', { name: 'Background colour' }).click();
  await expect(page.getByRole('radio', { name: 'Background White' })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Make group image larger' })).toBeDisabled();
  await page.getByRole('button', { name: 'Reset image size' }).click();
  await expect(page.getByLabel('Group image preview')).toHaveCSS('height', '150px');
  await page.getByRole('button', { name: 'Image gradient' }).click();
  await expect(page.getByRole('radio', { name: 'Dark top' })).toBeChecked();
  await page.getByRole('radio', { name: 'None', exact: true }).click();
  await expect(page.getByLabel('Group image preview').getByTestId('group-image-gradient')).toHaveCount(0);
  await page.getByRole('button', { name: 'Background colour' }).click();
  await page.getByRole('radio', { name: 'Background Black' }).click();
  await page.getByRole('radio', { name: 'Left' }).click();
  await page.getByRole('button', { name: 'Save group' }).click();
  await expect(dashboardContainer).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await expect(dashboardContainer.getByText('Ready for the stage')).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect.poll(async () => Math.abs((await dashboardContainer.boundingBox())!.x - (await detailsArea.boundingBox())!.x)).toBeLessThan(1);
  await page.getByRole('button', { name: 'Edit The Band group' }).click();
  await page.getByRole('radio', { name: 'Centre' }).click();
  await page.getByRole('button', { name: 'Save group' }).click();
  await expect.poll(async () => {
    const card = (await dashboardContainer.boundingBox())!;
    const area = (await detailsArea.boundingBox())!;
    return Math.abs(card.x + card.width / 2 - area.x - area.width / 2);
  }).toBeLessThan(1);
});

test('a full-width group image keeps the dashboard inset', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Create a group', exact: true }).click({ force: true });
  await page.getByLabel('Group name').fill('Wide group');
  await page.getByLabel('Group description').fill('Wide description');
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 300;
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Load image' }).click();
  await (await chooser).setFiles({ name: 'wide.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  await expect(page.getByLabel('Group image preview')).toBeVisible();
  await page.getByRole('button', { name: 'Create group' }).click();
  const area = page.getByTestId('group-details-area');
  const card = page.getByTestId('group-details-card');
  await expect.poll(async () => (await card.boundingBox())!.width).toBeCloseTo((await area.boundingBox())!.width, 0);
  const box = (await card.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(420 - 24);
  await page.setViewportSize({ width: 720, height: 860 });
  await expect.poll(async () => (await card.boundingBox())!.width).toBeCloseTo(624, 0);
  await page.setViewportSize({ width: 320, height: 860 });
  await expect.poll(async () => (await card.boundingBox())!.width).toBeCloseTo((await area.boundingBox())!.width, 0);
});

for (const mode of ['Replace current library', 'Add as copies', 'Preview merge'] as const) {
test(`snapshot preferences transfer optionally through ${mode}`, async ({ page }) => {
  await page.goto('/');
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 10;
    return canvas.toDataURL('image/png');
  });
  const snapshot = {
    format: 'dots-library-snapshot', version: 2, exportedAt: '2026-01-01T00:00:00.000Z',
    groups: [{ id: 'group', name: 'Band', order_index: 0 }],
    songs: [],
    setlists: [{
      id: 'one', name: 'First', order_index: 0, group_id: 'group', location: null, latitude: null,
      longitude: null, notes: null, date: null, time: null, items: [],
    }],
    preferences: {
      settings: { highContrast: true, backgroundColor: '#123456', backgroundImage: image,
        backgroundImageBlur: 3, backgroundImageDarkness: 40, lastExportAt: null, backupSnoozedUntil: null },
      themePreference: 'light', tagSize: 24,
      dashboardExpansion: { expandedSetlists: { one: true }, collapsedGroups: { group: true } },
    },
  };
  const openSnapshot = async () => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Import', exact: true }).click();
    await (await chooser).setFiles({ name: 'library.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(snapshot)) });
    await expect(page.getByRole('checkbox', { name: 'Copy settings and dashboard display state' })).not.toBeChecked();
  };
  const replace = async () => {
    await page.getByRole('button', { name: 'Replace current library' }).click();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm and apply' }).click();
  };
  await page.getByRole('button', { name: 'Open Settings' }).click();
  await openSnapshot();
  await replace();
  await expect(page.getByRole('switch', { name: 'High contrast' })).not.toBeChecked();
  await openSnapshot();
  await page.getByRole('checkbox', { name: 'Copy settings and dashboard display state' }).click();
  if (mode === 'Replace current library') {
    await replace();
  } else {
    await page.getByRole('button', { name: mode }).click();
    if (mode === 'Preview merge') await page.getByRole('button', { name: 'Apply merge' }).click();
    await page.getByRole('button', { name: 'Confirm and apply' }).click();
  }
  await expect(page.getByRole('switch', { name: 'High contrast' })).toBeChecked();
  await expect(page.getByText('Last exported: Never')).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Tag size' }).locator('..').getByText('24', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Theme options' }).click();
  await expect(page.getByRole('button', { name: 'Light theme' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'App background image options' }).click();
  await expect(page.getByTestId('app-background-preview-image').locator('img')).toBeAttached();
  await page.getByRole('button', { name: 'App background image filter options' }).click();
  await expect(page.getByRole('slider', { name: 'Background image softness' }).locator('..').getByText('3', { exact: true })).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Background image darkness' }).locator('..').getByText('40', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Dashboard, back' }).click();
  await expect(page.getByRole('button', { name: 'Dismiss backup reminder' })).toBeVisible();
  await page.getByRole('button', { name: mode === 'Add as copies' ? 'Expand Band (2) group' : 'Expand Band group' }).click();
  await expect(page.getByRole('button', { name: 'Collapse First' })).toBeVisible();
});
}

test('snapshot import previews and merges a changed song', async ({ page }) => {
  const snapshot = (title: string) => ({
    format: 'dots-library-snapshot', version: 1, exportedAt: '2026-01-01T00:00:00.000Z',
    groups: [{ id: 'group', name: 'Band', order_index: 0 }],
    setlists: ['First', 'Second'].map((name, order_index) => ({
      id: name, name, order_index, group_id: 'group', location: null, latitude: null, longitude: null,
      notes: null, date: null, time: null, items: [
        { kind: 'song', id: 'song-1', sort_order: 0 },
        ...(order_index === 0 ? [{ kind: 'break', id: 'break-1', sort_order: 1, duration_minutes: 10 }] : []),
      ],
    })),
    songs: [
      { id: 'solo', title: 'Solo', notes_raw_text: '', font_size: 18, cue_document: null, tags: null, group_id: 'group', sort_order: 0, is_note: 0 },
      { id: 'song-1', title, notes_raw_text: 'C G', font_size: 18, cue_document: null, tags: null, group_id: null, sort_order: null, is_note: 0 },
    ],
  });

  const openSnapshot = async (title: string) => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Import', exact: true }).click();
    await (await chooser).setFiles({ name: 'library.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(snapshot(title))) });
    await expect(page.getByRole('button', { name: 'Replace current library' })).toBeVisible();
  };
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Settings' }).click();
  await page.getByRole('switch', { name: 'High contrast' }).click();
  await expect(page.getByRole('switch', { name: 'High contrast' })).toBeChecked();
  await openSnapshot('Original');
  await page.getByRole('button', { name: 'Replace current library' }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm and apply' }).click();
  await expect(page.getByRole('button', { name: 'Replace current library' })).not.toBeVisible();

  await openSnapshot('Updated');
  await page.getByRole('button', { name: 'Preview merge' }).click();
  await page.getByRole('radio', { name: /Use snapshot/ }).click();
  await page.getByRole('button', { name: 'Apply merge' }).click();
  await page.getByRole('button', { name: 'Confirm and apply' }).click();
  await expect(page.getByRole('button', { name: 'Replace current library' })).not.toBeVisible();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  const malformed = snapshot('Corrupt');
  malformed.setlists[0].items[0].id = 'missing';
  await (await chooser).setFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(malformed)) });
  await expect(page.getByRole('button', { name: 'Close', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('switch', { name: 'High contrast' })).toBeChecked();
  await page.getByRole('link', { name: 'Dashboard, back' }).click();
  await page.getByRole('button', { name: 'Expand First' }).click();
  await page.getByRole('button', { name: 'Expand Second' }).click();
  await expect(page.getByRole('button', { name: 'Play Updated' })).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Play Solo' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Delete break from First' })).toHaveCount(1);
});

test('merge reviews suggested group and song matches from independent libraries', async ({ page }) => {
  const snapshot = (prefix: string, text: string) => ({
    format: 'dots-library-snapshot', version: 1, exportedAt: '2026-01-01T00:00:00.000Z',
    groups: [{ id: `${prefix}-group`, name: 'Band', order_index: 0 }],
    songs: [{ id: `${prefix}-song`, title: 'Song', notes_raw_text: text, font_size: 18, cue_document: null, tags: null, group_id: `${prefix}-group`, sort_order: 0, is_note: 0 }],
    setlists: [],
  });
  const open = async (prefix: string, text: string) => {
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Import', exact: true }).click();
    await (await chooser).setFiles({ name: 'library.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(snapshot(prefix, text))) });
    await expect(page.getByRole('button', { name: 'Preview merge' })).toBeVisible();
  };
  await page.goto('/');
  await page.getByRole('button', { name: 'Open Settings' }).click();
  await open('local', 'Original');
  await page.getByRole('button', { name: 'Replace current library' }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm and apply' }).click();
  await open('incoming', 'Changed');
  await page.getByRole('button', { name: 'Preview merge' }).click();
  await expect(page.getByText('Possible matches')).toBeVisible();
  await expect(page.getByRole('button', { name: '2 matches to review' })).toBeDisabled();
  await page.getByRole('radio', { name: 'Same item' }).nth(0).click();
  await page.getByRole('radio', { name: 'Same item' }).nth(1).click();
  await page.getByRole('button', { name: 'Review differences' }).click();
  await expect(page.getByText('0 new items will be added.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Compare details' }).click();
  await expect(page.getByText(/Plain text:/).first()).toBeVisible();
  await page.getByRole('radio', { name: 'Use snapshot' }).click();
  await page.getByRole('button', { name: 'Apply merge' }).click();
  await page.getByRole('button', { name: 'Confirm and apply' }).click();
  await page.getByRole('link', { name: 'Dashboard, back' }).click();
  await expect(page.getByRole('button', { name: 'Collapse Band group' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Play Song' })).toHaveCount(1);
});
