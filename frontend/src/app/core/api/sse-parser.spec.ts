import { parseSseChunk } from './sse-parser';

describe('parseSseChunk', () => {
  it('estrae gli eventi completi e conserva il frame incompleto', () => {
    const text =
      'data: {"type":"text_delta","delta":"Ciao"}\n\n' +
      ': ping\n\n' +
      'data: {"type":"done","messageId":"m1"}\n\n' +
      'data: {"type":"text_de';

    const result = parseSseChunk(text);

    expect(result.events).toEqual([
      { type: 'text_delta', delta: 'Ciao' },
      { type: 'done', messageId: 'm1' },
    ]);
    expect(result.rest).toBe('data: {"type":"text_de');
  });

  it('ignora i frame non JSON e restituisce rest vuoto a fine stream', () => {
    const result = parseSseChunk('data: non json\n\n');

    expect(result.events).toEqual([]);
    expect(result.rest).toBe('');
  });

  it('con testo vuoto non produce niente', () => {
    expect(parseSseChunk('')).toEqual({ events: [], rest: '' });
  });
});
