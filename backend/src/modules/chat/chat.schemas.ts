import { z } from 'zod';
import { CHAT_LIMITS } from '../../config/constants.ts';

export const ConversationParamsSchema = z.object({
  id: z.uuid(),
});

export const SendMessageSchema = z
  .object({
    message: z.string().trim().min(1).max(CHAT_LIMITS.MAX_MESSAGE_LENGTH),
  })
  .strict();
