import { FilterQuery, Schema } from 'mongoose';
import { IPaginationOptions, IPaginationResult } from '../types/pagination';

const paginate = <T>(schema: Schema<T>) => {
  schema.statics.paginate = async function (
    filter: FilterQuery<T>,
    options: IPaginationOptions
  ): Promise<IPaginationResult<T>> {
    const limit = options.limit ?? 10;
    const page = options.page ?? 1;
    const sortBy = options.sortBy ?? 'createdAt';
    const sortOrder = options.sortOrder ?? -1;
    const select = options.select;

    // Count total documents
    const totalResults = await this.countDocuments(filter).exec();
    const totalPages = Math.ceil(totalResults / limit);

    // Ensure page is within valid range
    const effectivePage = Math.min(Math.max(1, page), totalPages || 1);

    // Calculate skip based on pagination type
    let skip: number;
    skip = Math.max(0, (effectivePage - 1) * limit);
    // Final safety check to ensure skip is never negative
    skip = Math.max(0, skip);

    let query = this.find(filter)
      .sort({ [sortBy]: sortOrder })
      .skip(skip)
      .limit(limit);

    // Apply select if provided
    if (select) {
      query = query.select(select);
    }

    // populate if provided
    if (options.populate) {
      query = query.populate(options.populate);
    }

    const results = await query.exec();

    return {
      data: results,
      pagination: {
        page: effectivePage,
        limit,
        totalPages,
        totalResult: totalResults,
        
      },
    };
  };
};

export default paginate;
