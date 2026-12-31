import type { NextFunction, Request, Response } from 'express';
import { AppError } from '@/shared/errors/app-error.js';
import type { GetCategories } from '../../application/useCases/GetCategories.js';
import type { GetPopularProducts } from '../../application/useCases/GetPopularProducts.js';
import type { GetProductPrices } from '../../application/useCases/GetProductPrices.js';
import type { SearchProducts } from '../../application/useCases/SearchProducts.js';
import { CategoryNotFoundError, ProductNotFoundError } from '../../domain/product.js';
import type { CompareBasket } from '../../application/useCases/CompareBasket.js';
import type { ProductRepository } from '../../application/ports/ProductRepository.js';
import { storeKey } from '../../domain/normalize.js';
import {
  basketSchema,
  categorySchema,
  cityQuerySchema,
  pageQuerySchema,
  popularQuerySchema,
  productIdSchema,
  searchQuerySchema,
  storeQuerySchema,
} from './products.schemas.js';

/** Una ciudad mal escrita no deja sin precios: se ignora. */
const cityOf = (request: Request) => cityQuerySchema.safeParse(request.query).data?.city;

export class ProductsController {
  constructor(
    private readonly getPopular: GetPopularProducts,
    private readonly searchProducts: SearchProducts,
    private readonly getPrices: GetProductPrices,
    private readonly getCategories: GetCategories,
    private readonly compareBasket: CompareBasket,
    private readonly repository: Pick<ProductRepository, 'cities' | 'corrections'>,
  ) {}

  cities = (_request: Request, response: Response, next: NextFunction): void => {
    this.repository
      .cities()
      .then((data) => response.json({ data }))
      .catch(next);
  };

  /** Lo que varias personas corrigieron igual al leer tickets de esa tienda. */
  names = (request: Request, response: Response, next: NextFunction): void => {
    const query = storeQuerySchema.safeParse(request.query);
    const key = query.success && storeKey(query.data.store);
    if (!key) return next(new AppError('Falta la tienda', 400, 'INVALID_QUERY'));
    this.repository
      .corrections(key)
      .then((data) => response.json({ data }))
      .catch(next);
  };

  basket = (request: Request, response: Response, next: NextFunction): void => {
    const body = basketSchema.safeParse(request.body);
    if (!body.success) return next(new AppError('La lista no es válida', 400, 'INVALID_BASKET'));
    this.compareBasket
      .execute(body.data.items, body.data.city)
      .then((data) => response.json({ data }))
      .catch(next);
  };

  popular = (request: Request, response: Response, next: NextFunction): void => {
    const query = popularQuerySchema.safeParse(request.query);
    if (!query.success) {
      return next(new AppError('La categoría no es válida', 400, 'INVALID_QUERY'));
    }
    const { category, near } = query.data;
    const city = cityOf(request);
    // Sin ciudad contaría los de todas partes como si fueran de la suya.
    if (near === '1' && !city) {
      return next(new AppError('Falta la ciudad', 400, 'INVALID_QUERY'));
    }
    this.getPopular
      .execute(new Date(), city, { category, near: near === '1' })
      .then((data) => response.json({ data }))
      .catch(next);
  };

  search = (request: Request, response: Response, next: NextFunction): void => {
    const query = searchQuerySchema.safeParse(request.query);
    if (!query.success) {
      return next(new AppError('Escribe entre 2 y 60 caracteres', 400, 'INVALID_QUERY'));
    }
    this.searchProducts
      .execute(query.data.q, new Date(), query.data.city)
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
    const page = pageQuerySchema.safeParse(request.query);
    if (!page.success) return next(new AppError('La página no es válida', 400, 'INVALID_QUERY'));
    this.getCategories
      .one(params.data.slug, new Date(), cityOf(request), page.data)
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
