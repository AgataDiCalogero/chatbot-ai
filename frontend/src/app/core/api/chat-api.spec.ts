import { HttpEventType, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ChatApi } from './chat-api';
import { API_BASE_URL } from '../config/api-config';
import type { ChatStreamEvent } from '@planty-chef/contracts';

describe('ChatApi', () => {
  let api: ChatApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_BASE_URL, useValue: 'http://api.test' },
      ],
    });
    api = TestBed.inject(ChatApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('crea una conversazione sull’URL del backend', () => {
    let id = '';
    api.createConversation().subscribe((r) => (id = r.id));

    const req = http.expectOne('http://api.test/api/conversations');
    expect(req.request.method).toBe('POST');
    req.flush({ id: 'c1' });

    expect(id).toBe('c1');
  });

  it('legge lo storico', () => {
    api.getHistory('c1').subscribe();

    const req = http.expectOne('http://api.test/api/conversations/c1/messages');
    expect(req.request.method).toBe('GET');
    req.flush({ id: 'c1', messages: [] });
  });

  it('trasforma il testo parziale in eventi, senza ripetere quelli già emessi', () => {
    const received: ChatStreamEvent[] = [];
    api.sendMessage('c1', 'ciao').subscribe((e) => received.push(e));
    const req = http.expectOne('http://api.test/api/conversations/c1/messages');
    expect(req.request.body).toEqual({ message: 'ciao' });

    const first = 'data: {"type":"text_delta","delta":"Ci"}\n\ndata: {"type":"text_de';
    const second = first + 'lta","delta":"ao"}\n\n';
    const full = second + 'data: {"type":"done","messageId":"m1"}\n\n';
    req.event({ type: HttpEventType.DownloadProgress, loaded: first.length, partialText: first });
    req.event({ type: HttpEventType.DownloadProgress, loaded: second.length, partialText: second });
    req.flush(full);

    expect(received).toEqual([
      { type: 'text_delta', delta: 'Ci' },
      { type: 'text_delta', delta: 'ao' },
      { type: 'done', messageId: 'm1' },
    ]);
  });
});
