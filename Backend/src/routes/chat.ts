import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { validateBody } from '../middleware/validate.js';
import type { ChatService } from '../services/chatService.js';

const createSessionSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  language: z.enum(['en', 'ml', 'mixed']).optional(),
});

const sendMessageSchema = z.object({
  content: z.string().min(1).max(8000),
  language: z.enum(['en', 'ml', 'mixed']).optional(),
  asOfDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  topK: z.number().int().min(1).max(20).optional(),
  stream: z.boolean().optional(),
});

const feedbackSchema = z.object({
  messageId: z.string().min(1),
  rating: z.enum(['helpful', 'unhelpful']),
  comment: z.string().max(2000).optional(),
});

export function createChatRouter(
  chatService: ChatService,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);

  router.post(
    '/sessions',
    validateBody(createSessionSchema),
    async (req, res, next) => {
      try {
        const session = await chatService.createSession(
          req.user!.id,
          req.body.title,
          req.body.language ?? 'en',
        );
        res.status(201).json({ session });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/sessions', async (req, res, next) => {
    try {
      const sessions = await chatService.listSessions(req.user!.id);
      res.json({ sessions });
    } catch (err) {
      next(err);
    }
  });

  router.get('/sessions/:id', async (req, res, next) => {
    try {
      const data = await chatService.getSessionWithMessages(req.params.id, req.user!.id);
      res.json(data);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/sessions/:id/messages',
    validateBody(sendMessageSchema),
    async (req, res, next) => {
      const wantsStream =
        req.body.stream === true ||
        req.query.stream === 'true' ||
        req.headers.accept?.includes('text/event-stream');

      if (!wantsStream) {
        try {
          const result = await chatService.sendMessage(
            req.params.id,
            req.user!.id,
            req.body.content,
            {
              language: req.body.language,
              asOfDate: req.body.asOfDate,
              topK: req.body.topK,
            },
          );
          res.status(201).json(result);
        } catch (err) {
          next(err);
        }
        return;
      }

      // Server-Sent Events (SSE) streaming response
      let closed = false;
      req.on('close', () => {
        closed = true;
      });

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const writeEvent = (event: string, data: unknown) => {
        if (closed) return;
        res.write(`event: ${event}\n`);
        res.write(`data: ${JSON.stringify(data)}\n\n`);
      };

      try {
        const result = await chatService.sendMessage(
          req.params.id,
          req.user!.id,
          req.body.content,
          {
            language: req.body.language,
            asOfDate: req.body.asOfDate,
            topK: req.body.topK,
          },
        );

        if (closed) return;

        writeEvent('meta', {
          userMessageId: result.userMessage.id,
          assistantMessageId: result.assistantMessage.id,
          language: result.ragResponse.language,
          insufficientEvidence: result.ragResponse.insufficientEvidence,
          modelUsed: result.ragResponse.modelUsed,
        });

        // Stream answer tokens in small chunks
        const words = result.ragResponse.answer.split(/(\s+)/);
        const chunkSize = 8;
        for (let i = 0; i < words.length; i += chunkSize) {
          if (closed) return;
          const delta = words.slice(i, i + chunkSize).join('');
          writeEvent('token', { delta });
        }

        writeEvent('citations', {
          citations: result.ragResponse.citations,
          relatedInstruments: result.ragResponse.relatedInstruments,
        });

        writeEvent('done', {
          assistantMessage: result.assistantMessage,
          sources: result.sources,
        });

        if (!closed) {
          res.end();
        }
      } catch (err) {
        if (!closed) {
          const message = err instanceof Error ? err.message : 'Streaming failed';
          writeEvent('error', { message });
          res.end();
        }
      }
    },
  );

  router.post(
    '/sessions/:id/feedback',
    validateBody(feedbackSchema),
    async (req, res, next) => {
      try {
        const feedback = await chatService.submitFeedback(
          req.params.id,
          req.body.messageId,
          req.user!.id,
          req.body.rating,
          req.body.comment,
        );
        res.status(201).json({ feedback });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
