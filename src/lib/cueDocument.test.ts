import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  createCueDocumentFromText,
  flattenCueDocument,
  getVisibleCueBlocks,
  insertCueTab,
  parseCueDocument,
  serializeCueDocument,
  updateCueTableCell,
  updateCueTextBlock,
} from './cueDocument';

test('tab insertion replaces the selection using UTF-16 offsets', () => {
  assert.deepEqual(insertCueTab('A😀BC', { start: 3, end: 4 }), {
    text: 'A😀\tC',
    selection: { start: 4, end: 4 },
  });
  assert.deepEqual(insertCueTab('A\tB', { start: 3, end: 3 }), {
    text: 'A\tB\t',
    selection: { start: 4, end: 4 },
  });
});

test('tabs survive cue document serialization and flattening', () => {
  const document = createCueDocumentFromText('C\tG\nA\tB');
  const restored = parseCueDocument(serializeCueDocument(document));
  assert.equal(flattenCueDocument(restored), 'C\tG\nA\tB');
});

test('legacy multiline cue text becomes one text block', () => {
  const text = 'Chords: C G\nLyrics start here';
  const document = createCueDocumentFromText(text);

  assert.equal(document.blocks.length, 1);
  assert.equal(document.blocks[0].type, 'text');
  assert.equal(flattenCueDocument(document), text);
});

test('cue documents preserve section styles and table rows through serialization', () => {
  const document = {
    version: 1 as const,
    blocks: [
      { id: 'section', type: 'section' as const, text: 'Chords', color: '#FFCC00' as const },
      {
        id: 'table',
        type: 'table' as const,
        rows: [
          ['Verse', 'Chorus'],
          ['C', 'G'],
        ],
        font_size: 22,
        color: '#4FC3F7' as const,
      },
    ],
  };

  assert.deepEqual(parseCueDocument(serializeCueDocument(document)), document);
  assert.equal(flattenCueDocument(document), 'Chords\nVerse | Chorus\nC | G');
});

test('block alignments round-trip and missing alignment retains the centred default', () => {
  const document = {
    version: 1 as const,
    blocks: [
      { id: 'text', type: 'text' as const, text: 'Lyrics', alignment: 'left' as const },
      { id: 'heading', type: 'section' as const, text: 'Bridge', alignment: 'right' as const },
      { id: 'table', type: 'table' as const, rows: [['C', 'G']], alignment: 'center' as const },
      { id: 'legacy', type: 'text' as const, text: 'Older cue' },
    ],
  };
  assert.deepEqual(parseCueDocument(serializeCueDocument(document)), document);
  assert.equal(parseCueDocument(serializeCueDocument(document)).blocks[3].alignment ?? 'center', 'center');
  assert.throws(
    () => parseCueDocument(JSON.stringify({ version: 1, blocks: [{ id: 'cue', type: 'text', text: 'X', alignment: 'justify' }] })),
    /invalid alignment/,
  );
});

test('generated legacy columns retain individual cue alignments', () => {
  const document = {
    version: 1 as const,
    blocks: [
      { id: 'key-label', type: 'section' as const, text: 'Key / capo' },
      { id: 'key-value', type: 'text' as const, text: 'C', alignment: 'left' as const },
      { id: 'chord-label', type: 'section' as const, text: 'Chords' },
      { id: 'chord-value', type: 'text' as const, text: 'C G', alignment: 'right' as const },
    ],
  };
  assert.deepEqual(getVisibleCueBlocks(document), [{
    id: 'performance-columns-key-label',
    type: 'table',
    rows: [['C', 'C G']],
    cellAlignments: ['left', 'right'],
  }]);
  assert.deepEqual(getVisibleCueBlocks({ ...document, blocks: document.blocks.slice(0, 2) }), [{
    id: 'performance-value-key-label',
    type: 'text',
    text: 'C',
    alignment: 'left',
  }]);
});

test('inline cue updates preserve unrelated blocks, styles, and table cells', () => {
  const document = {
    version: 1 as const,
    blocks: [
      { id: 'section', type: 'section' as const, text: 'Verse', color: '#FFCC00' as const },
      { id: 'cue', type: 'text' as const, text: 'Old lyric' },
      { id: 'table', type: 'table' as const, rows: [['C', 'G'], ['Am', 'F']] },
    ],
  };
  const withText = updateCueTextBlock(document, 'cue', 'New lyric');
  const withCell = updateCueTableCell(withText, 'table', 1, 0, 'Dm');

  assert.deepEqual(document.blocks[1], { id: 'cue', type: 'text', text: 'Old lyric' });
  assert.deepEqual(withCell.blocks, [
    { id: 'section', type: 'section', text: 'Verse', color: '#FFCC00' },
    { id: 'cue', type: 'text', text: 'New lyric' },
    { id: 'table', type: 'table', rows: [['C', 'G'], ['Dm', 'F']] },
  ]);
});

test('performance views hide generated section labels but retain cues and tables', () => {
  const document = {
    version: 1 as const,
    blocks: [
      { id: 'key-label', type: 'section' as const, text: 'Key / capo' },
      { id: 'key-value', type: 'text' as const, text: 'E' },
      { id: 'chord-label', type: 'section' as const, text: 'Chords' },
      { id: 'chord-value', type: 'text' as const, text: 'Em G C' },
      { id: 'lyrics-label', type: 'section' as const, text: 'Lyrics / cues' },
      { id: 'lyrics-value', type: 'text' as const, text: 'Sing this line' },
      { id: 'custom-label', type: 'section' as const, text: 'Bridge' },
      { id: 'lyrics', type: 'text' as const, text: 'Sing this line' },
      { id: 'table', type: 'table' as const, rows: [['Verse', 'Chorus'], ['C', 'G']] },
    ],
  };

  assert.deepEqual(
    getVisibleCueBlocks(document).map((block) => block.id),
    ['performance-columns-key-label', 'custom-label', 'lyrics', 'table'],
  );
  assert.deepEqual(
    getVisibleCueBlocks(document)[0],
    {
      id: 'performance-columns-key-label',
      type: 'table',
      rows: [['E', 'Em G C', 'Sing this line']],
    },
  );
});

test('cue documents reject non-rectangular tables and unsupported colors', () => {
  assert.throws(
    () =>
      parseCueDocument(
        JSON.stringify({
          version: 1,
          blocks: [{ id: 'table', type: 'table', rows: [['A', 'B'], ['C', 'D', 'E']] }],
        }),
      ),
    { message: 'Table in cue block 1 has inconsistent column counts.' },
  );

  assert.throws(
    () =>
      parseCueDocument(
        JSON.stringify({
          version: 1,
          blocks: [{ id: 'cue', type: 'text', text: 'Cue', color: '#123456' }],
        }),
      ),
    { message: 'Cue block 1 has an invalid text color.' },
  );
});
