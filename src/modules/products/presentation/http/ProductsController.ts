import type { NextFunction, Request, Response } from 'express';
import { AppError } from '@/shared/errors/app-error.js';
import type { GetCategories } from '../../application/useCases/GetCategories.js';
import type { GetPopularProducts } from '../../application/useCases/GetPopularProducts.js';
import type { GetProductPrices } from '../../application/useCases/GetProductPrices.js';
import type { SearchProducts } from '../../application/useCases/SearchProducts.js';
import { CategoryNotFoundError, ProductNotFoundError } from '../../domain/product.js';
import { categorySchema, productIdSchema, searchQuerySchema } from './products.schemas.js';

export class ProductsController {
  constructor(
    private readonly getPopular: GetPopularProducts,
    private readonly searchProducts: SearchProducts,
    private readonly getPrices: GetProductPrices,
    private readonly getCategories: GetCategories,
  ) {}

  popular = (_request: Request, response: Response, next: NextFunction): void => {
    this.getPopular
      .execute()
      .then((data) => response.json({ data }))
      .catch(next);
  };

  search = (request: Request, response: Response, next: NextFunction): void => {
    const query = searchQuerySchema.safeParse(request.query);
    if (!query.success) {
      return next(new AppError('Escribe entre 2 y 60 caracteres', 400, 'INVALID_QUERY'));
    }
    this.searchProducts
      .execute(query.data.q)
      .then((data) => response.json({ data }))
      .catch(next);
  };

  categories = (_request: Request, response: Response, next: NextFunction): void => {
    this.getCategories
      .execute()
      .then((data) => response.json({ data }))
      .catch(next);
  };

  category = (request: Request, response: Response, next: NextFunction): void => {
    const params = categorySchema.safeParse(request.params);
    if (!params.success) return next(new CategoryNotFoundError());
    this.getCategories
      .one(params.data.slug)
      .then((data) => response.json({ data }))
      .catch(next);
  };

  prices = (request: Request, response: Response, next: NextFunction): void => {
    const params = productIdSchema.safeParse(request.params);
    if (!params.success) return next(new ProductNotFoundError());
    this.getPrices
      .execute(params.data.id)
      .then((data) => response.json({ data }))
      .catch(next);
  };
}
