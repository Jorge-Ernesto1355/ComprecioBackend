import type { NextFunction, Request, Response } from 'express';
import { AppError } from '@/shared/errors/app-error.js';
import type { CheckTicket } from '../../application/useCases/CheckTicket.js';
import type { DeleteTicket } from '../../application/useCases/DeleteTicket.js';
import type { GetHome } from '../../application/useCases/GetHome.js';
import type { ListTickets } from '../../application/useCases/ListTickets.js';
import type { SaveTicket } from '../../application/useCases/SaveTicket.js';
import {
  checkSchema,
  clientIdSchema,
  monthQuerySchema,
  saveTicketSchema,
} from './tickets.schemas.js';

export class TicketsController {
  constructor(
    private readonly saveTicket: SaveTicket,
    private readonly getHome: GetHome,
    private readonly deleteTicket: DeleteTicket,
    private readonly listTickets: ListTickets,
    private readonly checkTicket: CheckTicket,
  ) {}

  check = (request: Request, response: Response, next: NextFunction): void => {
    const body = checkSchema.safeParse(request.body);
    if (!body.success) {
      return next(new AppError('El ticket no es válido', 400, 'INVALID_TICKET'));
    }
    this.checkTicket
      .execute(body.data.items)
      .then((data) => response.json({ data }))
      .catch(next);
  };

  remove = (request: Request, response: Response, next: NextFunction): void => {
    const clientId = clientIdSchema.safeParse(request.params.clientId);
    if (!clientId.success) {
      return next(new AppError('El ticket no es válido', 400, 'INVALID_TICKET'));
    }
    this.deleteTicket
      .execute(request.get('x-device-token'), clientId.data)
      .then((data) => response.json({ data }))
      .catch(next);
  };

  list = (request: Request, response: Response, next: NextFunction): void => {
    response.setHeader('Cache-Control', 'no-store');
    this.listTickets
      .execute(request.get('x-device-token'))
      .then((data) => response.json({ data }))
      .catch(next);
  };

  save = (request: Request, response: Response, next: NextFunction): void => {
    const body = saveTicketSchema.safeParse(request.body);
    if (!body.success) {
      return next(new AppError('El ticket no es válido', 400, 'INVALID_TICKET'));
    }
    this.saveTicket
      .execute(request.get('x-device-token'), body.data)
      .then(({ id, created }) => response.status(created ? 201 : 200).json({ data: { id } }))
      .catch(next);
  };

  home = (request: Request, response: Response, next: NextFunction): void => {
    response.setHeader('Cache-Control', 'no-store');
    this.getHome
      .execute(request.get('x-device-token'))
      .then((data) => response.json({ data }))
      .catch(next);
  };

  review = (request: Request, response: Response, next: NextFunction): void => {
    response.setHeader('Cache-Control', 'no-store');
    const clientId = clientIdSchema.safeParse(request.params.clientId);
    if (!clientId.success) {
      return next(new AppError('El ticket no es válido', 400, 'INVALID_TICKET'));
    }
    this.getHome
      .review(request.get('x-device-token'), clientId.data)
      .then((data) => response.json({ data }))
      .catch(next);
  };

  usual = (request: Request, response: Response, next: NextFunction): void => {
    response.setHeader('Cache-Control', 'no-store');
    this.getHome
      .usual(request.get('x-device-token'))
      .then((data) => response.json({ data }))
      .catch(next);
  };

  achievements = (request: Request, response: Response, next: NextFunction): void => {
    response.setHeader('Cache-Control', 'no-store');
    this.getHome
      .achievements(request.get('x-device-token'))
      .then((data) => response.json({ data }))
      .catch(next);
  };

  month = (request: Request, response: Response, next: NextFunction): void => {
    response.setHeader('Cache-Control', 'no-store');
    const query = monthQuerySchema.safeParse(request.query);
    if (!query.success) return next(new AppError('El mes no es válido', 400, 'INVALID_MONTH'));
    this.getHome
      .month(request.get('x-device-token'), query.data.month)
      .then((data) => response.json({ data }))
      .catch(next);
  };
}
