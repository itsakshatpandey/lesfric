import {
  CategoryIdParamsSchema,
  CreateCategoryRequestSchema,
  PatchCategoryRequestSchema,
} from '@lesfric/contracts';
import type { Request, Response } from 'express';
import { requireCtx } from '../../../../shared/http/request-context.js';
import { parseBody, parseParams } from '../../../../shared/http/validate.js';
import type { CategoryService } from '../services/category.service.js';
import { toCategoryResponse } from './presenters.js';

export class CategoryController {
  constructor(private readonly categories: CategoryService) {}

  list = async (req: Request, res: Response) => {
    res.json((await this.categories.list(requireCtx(req))).map(toCategoryResponse));
  };

  create = async (req: Request, res: Response) => {
    const category = await this.categories.create(
      requireCtx(req),
      parseBody(CreateCategoryRequestSchema, req),
    );
    res.status(201).json(toCategoryResponse(category));
  };

  patch = async (req: Request, res: Response) => {
    const category = await this.categories.patch(
      requireCtx(req),
      parseParams(CategoryIdParamsSchema, req).id,
      parseBody(PatchCategoryRequestSchema, req),
    );
    res.json(toCategoryResponse(category));
  };

  remove = async (req: Request, res: Response) => {
    await this.categories.delete(requireCtx(req), parseParams(CategoryIdParamsSchema, req).id);
    res.status(204).end();
  };
}
