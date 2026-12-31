import type { PrismaClient } from '@prisma/client';
import express, { Router, type RequestHandler } from 'express';
import { rateLimit } from '@/shared/config/http/rate-limiter.js';
import { CheckTicket } from '../../application/useCases/CheckTicket.js';
import { DeleteTicket } from '../../application/useCases/DeleteTicket.js';
import { GetHome } from '../../application/useCases/GetHome.js';
import { ListTickets } from '../../application/useCases/ListTickets.js';
import { SaveTicket } from '../../application/useCases/SaveTicket.js';
import { hashDeviceToken } from '../../domain/deviceToken.js';
import { PrismaHomeRepository } from '../../infrastructure/persistence/PrismaHomeRepository.js';
import { PrismaTicketRepository } from '../../infrastructure/persistence/PrismaTicketRepository.js';
import { TicketsController } from './TicketsController.js';

export function ticketsRouter(prisma: PrismaClient) {
  const tickets = new PrismaTicketRepository(prisma);
  const controller = new TicketsController(
    new SaveTicket(tickets),
    new GetHome(new PrismaHomeRepository(prisma)),
    new DeleteTicket(tickets),
    new ListTickets(tickets),
    new CheckTicket(tickets),
  );
  const router = Router();
  // Sin token no se lee ni el cuerpo.
  const known: RequestHandler = (request, _response, next) => {
    hashDeviceToken(request.get('x-device-token'));
    next();
  };
  const body = express.json({ limit: '512kb' });
  router.post('/tickets', rateLimit(30, 60_000), known, body, controller.save);
  router.post('/tickets/check', rateLimit(30, 60_000), known, body, controller.check);
  router.get('/tickets', rateLimit(10, 60_000), controller.list);
  router.delete('/tickets/:clientId', rateLimit(30, 60_000), controller.remove);
  router.get('/tickets/:clientId/review', rateLimit(60, 60_000), controller.review);
  router.get('/usual', rateLimit(60, 60_000), controller.usual);
  router.get('/home', rateLimit(120, 60_000), controller.home);
  router.get('/achievements', rateLimit(60, 60_000), controller.achievements);
  router.get('/home/month', rateLimit(120, 60_000), controller.month);
  return router;
}
