import type { PrismaClient } from '@prisma/client';
import express, { Router } from 'express';
import { rateLimit } from '@/shared/config/http/rate-limiter.js';
import { CompareBasket } from '../../application/useCases/CompareBasket.js';
import { GetCategories } from '../../application/useCases/GetCategories.js';
import { GetPopularProducts } from '../../application/useCases/GetPopularProducts.js';
import { GetProductPrices } from '../../application/useCases/GetProductPrices.js';
import { SearchProducts } from '../../application/useCases/SearchProducts.js';
import { PrismaProductRepository } from '../../infrastructure/persistence/PrismaProductRepository.js';
import { ProductsController } from './ProductsController.js';

export function productsRouter(prisma: PrismaClient) {
  const repository = new PrismaProductRepository(prisma);
  const controller = new ProductsController(
    new GetPopularProducts(repository),
    new SearchProducts(repository),
    new GetProductPrices(repository),
    new GetCategories(repository),
    new CompareBasket(repository),
    repository,
  );
  const router = Router();
  // La búsqueda pide una vez por pausa al escribir: límite holgado.
  router.use('/products', rateLimit(240, 60_000));
  // Públicos y sin datos de nadie: el navegador los guarda, pero siempre pregunta si cambiaron.
  router.get('/products/*', (_request, response, next) => {
    response.setHeader('Cache-Control', 'public, no-cache');
    next();
  });
  router.get('/products/popular', controller.popular);
  router.get('/products/cities', controller.cities);
  router.get('/products/names', controller.names);
  router.post(
    '/products/basket',
    rateLimit(60, 60_000),
    express.json({ limit: '16kb' }),
    controller.basket,
  );
  router.get('/products/search', controller.search);
  router.get('/products/categories', controller.categories);
  router.get('/products/categories/:slug', controller.category);
  router.get('/products/:id/prices', controller.prices);
  return router;
}
