import { HttpClient, HttpEventType } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { filter, map, mergeMap } from 'rxjs';
import type { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api-config';
import { parseSseChunk } from './sse-parser';
import type { HttpEvent } from '@angular/common/http';
import type {
  ChatStreamEvent,
  ConversationHistoryResponse,
  CreateConversationResponse,
  SendMessageRequest,
} from '@planty-chef/contracts';

/** Unico punto di accesso HTTP alla chat. Lo stream SSE arriva come eventi di progresso di HttpClient. */
@Injectable({ providedIn: 'root' })
export class ChatApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  createConversation(): Observable<CreateConversationResponse> {
    return this.http.post<CreateConversationResponse>(`${this.baseUrl}/api/conversations`, {});
  }

  getHistory(conversationId: string): Observable<ConversationHistoryResponse> {
    return this.http.get<ConversationHistoryResponse>(this.messagesUrl(conversationId));
  }

  /**
   * Emette un evento tipizzato per ogni frame SSE, man mano che arriva.
   * `partialText` è cumulativo: si tiene traccia di quanto è già stato letto.
   */
  sendMessage(conversationId: string, message: string): Observable<ChatStreamEvent> {
    const body: SendMessageRequest = { message };
    let consumed = 0;
    let pending = '';

    const drain = (fullText: string): ChatStreamEvent[] => {
      const { events, rest } = parseSseChunk(pending + fullText.slice(consumed));
      consumed = fullText.length;
      pending = rest;
      return events;
    };

    return this.http
      .post(this.messagesUrl(conversationId), body, {
        observe: 'events',
        responseType: 'text',
        reportProgress: true,
      })
      .pipe(
        map((event: HttpEvent<string>) => {
          if (event.type === HttpEventType.DownloadProgress && event.partialText !== undefined) {
            return drain(event.partialText);
          }
          if (event.type === HttpEventType.Response && event.body !== null) {
            return drain(event.body);
          }
          return [];
        }),
        filter((events) => events.length > 0),
        mergeMap((events) => events),
      );
  }

  private messagesUrl(conversationId: string): string {
    return `${this.baseUrl}/api/conversations/${encodeURIComponent(conversationId)}/messages`;
  }
}
